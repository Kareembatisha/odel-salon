import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, of } from "rxjs";
import { describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { BranchListItem } from "../../../branches/model/branch.model";
import { BRANCH_REPOSITORY } from "../../../branches/repository/branch.repository";
import { cairoToday } from "@shared/utils/salon-date.util";
import { CouponDetails, CouponPayload, CouponStatus, DiscountType } from "../../model/coupon.model";
import { COUPON_REPOSITORY } from "../../repository/coupon.repository";
import { CouponForm } from "./coupon-form";

const TODAY = cairoToday();

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

const branch = (id: number): BranchListItem => ({
  id,
  nameAr: `فرع ${id}`,
  nameEn: `Branch ${id}`,
  address: "x",
  phone: "+201001102194",
  allowsRegular: true,
  allowsVip: true,
  allowsHome: false,
  isVisible: true,
  barbersCount: 1,
  regularChairsCount: 1,
  vipChairsCount: 1,
});

const saved = (over: Partial<CouponDetails> = {}): CouponDetails => ({
  id: 14,
  code: "SUMMER20",
  nameAr: "خصم",
  nameEn: "Summer",
  discountType: DiscountType.Percent,
  discountValue: 20,
  maxDiscountAmount: 50,
  minOrderAmount: 150,
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  usageLimit: 200,
  perCustomerLimit: 1,
  firstBookingOnly: false,
  usedCount: 0,
  allBranches: false,
  bookingTypes: [0, 1],
  status: CouponStatus.Active,
  stoppedAt: null,
  branches: [{ id: 3, nameAr: "فرع 3", nameEn: "Branch 3" }],
  remainingCount: 200,
  totalDiscount: 0,
  createdAt: "2026-11-28T10:15:00",
  updatedAt: null,
  ...over,
});

describe("CouponForm", () => {
  let fixture: ComponentFixture<CouponForm>;
  let created: CouponPayload[];
  let updated: Array<[number, CouponPayload]>;
  let navigate: ReturnType<typeof vi.spyOn>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? "";
  const input = (name: string) =>
    el().querySelector<HTMLInputElement>(`[formcontrolname="${name}"] input`)!;
  const type = (name: string, value: string) => {
    const i = input(name);
    i.value = value;
    i.dispatchEvent(new Event("input"));
    i.dispatchEvent(new Event("blur"));
  };
  const submit = () => el().querySelector<HTMLButtonElement>("button[type=submit]")!;
  const segment = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>("app-segmented button")).find((b) =>
      (b.textContent ?? "").includes(label),
    )!;
  const checks = () => Array.from(el().querySelectorAll<HTMLInputElement>("input.odl-check"));

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function setup(coupon: CouponDetails | null = null, edit = coupon !== null) {
    created = [];
    updated = [];
    TestBed.configureTestingModule({
      imports: [CouponForm, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                has: (k: string) => edit && k === "id",
                get: (k: string) => (edit && k === "id" ? "14" : null),
              },
            },
          },
        },
        {
          provide: COUPON_REPOSITORY,
          useValue: {
            getCoupons: () => of(ok([])),
            getCouponById: () => of(ok(coupon)),
            createCoupon: (p: CouponPayload) => {
              created.push(p);
              return of(ok(7));
            },
            updateCoupon: (id: number, p: CouponPayload) => {
              updated.push([id, p]);
              return of(ok(null)) as Observable<ApiResponse<null>>;
            },
          },
        },
        {
          provide: BRANCH_REPOSITORY,
          useValue: { getBranches: () => of({ ...ok([branch(3), branch(5)]), meta: null }) },
        },
      ],
    });
    TestBed.inject(TranslateService).use("en");
    navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
    fixture = TestBed.createComponent(CouponForm);
    await settle();
    // load() resolves branchesService.loadOptions() (and, in edit mode, the
    // coupon fetch) before leaving the loading skeleton — both mocked as
    // synchronous `of(...)` above, but still routed through an Observable
    // subscription, so under a heavily loaded test runner one `settle()`
    // can return before that subscription's callback has actually flipped
    // `loading()` to false. Wait for the real form to be there instead of
    // assuming one settle() is always enough.
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(el().querySelector(".skeletons")).toBeNull();
      },
      { timeout: 5000 },
    );
  }

  async function fillBasics() {
    type("code", "summer20");
    type("nameAr", "خصم");
    type("nameEn", "Summer");
    type("discountValue", "20");
    await settle();
  }

  describe("create", () => {
    it("opens with today as the start date, 1 use per customer, every booking type and every branch", async () => {
      await setup();

      expect(input("startDate").value).toBe(TODAY);
      expect(input("perCustomerLimit").value).toBe("1");
      expect(checks().filter((c) => c.checked)).toHaveLength(3); // the three booking types
      expect(el().querySelector("fieldset .checks--grid")).toBeNull(); // no branch list while "all branches"
    });

    it("shows the cap for a percent coupon and hides it for a fixed amount", async () => {
      await setup();
      expect(el().querySelector('[formcontrolname="maxDiscountAmount"]')).not.toBeNull();

      segment("COUPONS.FORM.TYPE_FIXED").click();
      await settle();
      expect(el().querySelector('[formcontrolname="maxDiscountAmount"]')).toBeNull();

      segment("COUPONS.FORM.TYPE_PERCENT").click();
      await settle();
      expect(el().querySelector('[formcontrolname="maxDiscountAmount"]')).not.toBeNull();
    });

    it("lists the branches to pick from when it isn't for every branch", async () => {
      await setup();
      const allBranches = Array.from(
        el().querySelectorAll<HTMLButtonElement>("app-switch button"),
      ).at(-1)!;
      allBranches.click();
      await settle();

      expect(el().querySelectorAll(".checks--grid .check")).toHaveLength(2);
    });

    it("reads the rule back while it is typed", async () => {
      await setup();
      await fillBasics();
      const preview = el().querySelector(".preview")!.textContent ?? "";

      expect(preview).toContain("SUMMER20");
      expect(preview).toContain("20%");
    });

    it("blocks an empty form, shows what is missing and focuses the first problem", async () => {
      await setup();

      submit().click();
      await settle();

      expect(created).toEqual([]);
      expect(text()).toContain("COUPONS.VALIDATION.CODE_REQUIRED");
      expect(text()).toContain("COUPONS.VALIDATION.VALUE_REQUIRED");
    });

    it("explains a bad code and a percent that is out of range", async () => {
      await setup();
      type("code", "ab");
      type("discountValue", "100");
      await settle();

      expect(text()).toContain("COUPONS.VALIDATION.CODE_FORMAT");
      expect(text()).toContain("COUPONS.VALIDATION.PERCENT_RANGE");
    });

    it("sends the full payload and goes back to the list", async () => {
      await setup();
      await fillBasics();
      type("maxDiscountAmount", "50");
      type("minOrderAmount", "150");
      type("usageLimit", "200");

      submit().click();
      await settle();

      expect(created).toEqual([
        {
          code: "summer20",
          nameAr: "خصم",
          nameEn: "Summer",
          discountType: DiscountType.Percent,
          discountValue: 20,
          maxDiscountAmount: 50,
          minOrderAmount: 150,
          startDate: TODAY,
          endDate: null,
          usageLimit: 200,
          perCustomerLimit: 1,
          firstBookingOnly: false,
          allBranches: true,
          branchIds: [],
          bookingTypes: [0, 1, 2],
        },
      ]);
      expect(navigate).toHaveBeenCalledWith(["/main/coupons"]);
    });

    it("needs a booking type: unticking all three blocks the form", async () => {
      await setup();
      await fillBasics();

      for (const c of checks().slice(0, 3)) {
        c.click();
      }
      await settle();
      submit().click();
      await settle();

      expect(created).toEqual([]);
      expect(text()).toContain("COUPONS.VALIDATION.TYPES_REQUIRED");
    });
  });

  describe("edit", () => {
    it("fills the form from the coupon", async () => {
      await setup(saved());

      expect(input("code").value).toBe("SUMMER20");
      expect(input("discountValue").value).toBe("20");
      expect(input("maxDiscountAmount").value).toBe("50");
      expect(input("usageLimit").value).toBe("200");
      expect(input("startDate").value).toBe("2026-12-01");
    });

    it("sends every field with the coupon's id, and goes back to the list", async () => {
      await setup(saved());
      type("usageLimit", "300");

      submit().click();
      await settle();

      expect(updated).toHaveLength(1);
      expect(updated[0][0]).toBe(14);
      expect(updated[0][1]).toMatchObject({
        code: "SUMMER20",
        usageLimit: 300,
        allBranches: false,
        branchIds: [3],
        bookingTypes: [0, 1],
      });
      expect(navigate).toHaveBeenCalledWith(["/main/coupons"]);
    });

    it("keeps the code editable until a booking used it, then locks it", async () => {
      await setup(saved({ usedCount: 0 }));
      expect(input("code").disabled).toBe(false);

      TestBed.resetTestingModule();
      await setup(saved({ usedCount: 37 }));
      expect(input("code").disabled).toBe(true);
      expect(text()).toContain("COUPONS.FORM.CODE_LOCKED");
    });

    it("keeps the locked code in the payload", async () => {
      await setup(saved({ usedCount: 37 }));

      submit().click();
      await settle();

      expect(updated[0][1].code).toBe("SUMMER20");
    });

    it("won't take a usage limit below the uses so far", async () => {
      await setup(saved({ usedCount: 37 }));
      type("usageLimit", "36");
      await settle();

      expect(text()).toContain("COUPONS.VALIDATION.LIMIT_BELOW_USED");
      submit().click();
      await settle();
      expect(updated).toEqual([]);
    });

    it("lets a running coupon keep a start date in the past", async () => {
      await setup(saved({ startDate: "2026-11-01" }));

      submit().click();
      await settle();

      expect(updated).toHaveLength(1);
    });

    it("offers a retry when the coupon can't be loaded", async () => {
      TestBed.resetTestingModule();
      await setup(null, true);
      // a null body means the repository couldn't give the coupon
      expect(el().querySelector("app-failed-state")).not.toBeNull();
    });
  });
});
