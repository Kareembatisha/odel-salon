import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, of } from "rxjs";
import { describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../../auth/service/auth.service";
import { CouponDetails, CouponStatus, DiscountType } from "../../model/coupon.model";
import { COUPON_REPOSITORY } from "../../repository/coupon.repository";
import { CouponDetailsPage } from "./coupon-details";

const ALL = ["Coupon.View", "Coupon.Edit", "Coupon.Delete", "Booking.View"];

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

const coupon = (over: Partial<CouponDetails> = {}): CouponDetails => ({
  id: 14,
  code: "SUMMER20",
  nameAr: "خصم الصيف",
  nameEn: "Summer discount",
  discountType: DiscountType.Percent,
  discountValue: 20,
  maxDiscountAmount: 50,
  minOrderAmount: 150,
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  usageLimit: 200,
  perCustomerLimit: 1,
  firstBookingOnly: false,
  usedCount: 37,
  allBranches: false,
  bookingTypes: [0, 1],
  status: CouponStatus.Active,
  stoppedAt: null,
  branches: [
    { id: 3, nameAr: "مدينة نصر", nameEn: "Nasr City" },
    { id: 5, nameAr: "المعادي", nameEn: "Maadi" },
  ],
  remainingCount: 163,
  totalDiscount: 1620.5,
  createdAt: "2026-11-28T10:15:00Z",
  updatedAt: null,
  ...over,
});

describe("CouponDetailsPage", () => {
  let fixture: ComponentFixture<CouponDetailsPage>;
  let toggled: number[];
  let deleted: number[][];
  let reads: number;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => (el().textContent ?? "").replace(/\s+/g, " ");
  const button = (label: string) =>
    Array.from(
      el().querySelectorAll<HTMLElement>(
        "app-details-hero app-button button, app-details-hero app-button a",
      ),
    ).find((b) => (b.textContent ?? "").includes(label));

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function setup(c: CouponDetails | null = coupon(), perms: string[] = ALL) {
    toggled = [];
    deleted = [];
    reads = 0;
    TestBed.configureTestingModule({
      imports: [CouponDetailsPage, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([["id", "14"]]) } } },
        { provide: AuthService, useValue: { hasPermission: (p: string) => perms.includes(p) } },
        {
          provide: COUPON_REPOSITORY,
          useValue: {
            getCoupons: () => of(ok([])),
            getCouponById: () => {
              reads++;
              return of(ok(c));
            },
            toggleCouponStatus: (id: number) => {
              toggled.push(id);
              return of(ok(null)) as Observable<ApiResponse<null>>;
            },
            deleteCoupons: (p: { ids: number[] }) => {
              deleted.push(p.ids);
              return of(ok(null)) as Observable<ApiResponse<null>>;
            },
          },
        },
      ],
    });
    TestBed.inject(TranslateService).use("en");
    fixture = TestBed.createComponent(CouponDetailsPage);
    await settle();
  }

  it("shows the code, its status and the three figures", async () => {
    await setup();

    expect(el().querySelector("app-details-hero")?.textContent).toContain("SUMMER20");
    expect(text()).toContain("COUPONS.STATUS.ACTIVE");
    expect(text()).toContain("37");
    expect(text()).toContain("163");
    expect(text()).toContain("COUPONS.DETAILS.TOTAL_DISCOUNT");
  });

  it("reads the rule back and lists the branches by name", async () => {
    await setup();

    expect(text()).toContain("20%");
    expect(text()).toContain("COUPONS.RULE.PERCENT_CAPPED");
    expect(text()).toContain("Nasr City · Maadi");
  });

  it("says 'every branch' for an all-branches coupon and 'no limit' without a limit", async () => {
    await setup(
      coupon({ allBranches: true, branches: [], usageLimit: null, remainingCount: null }),
    );

    expect(text()).toContain("COUPONS.RULE.ALL_BRANCHES");
    expect(text()).toContain("COUPONS.NO_LIMIT");
  });

  it("links to the coupon's bookings (only once it was used, and with Booking.View)", async () => {
    await setup();
    const link = button("COUPONS.DETAILS.VIEW_BOOKINGS") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toContain("/main/bookings?couponId=14");

    TestBed.resetTestingModule();
    await setup(coupon({ usedCount: 0 }));
    expect(button("COUPONS.DETAILS.VIEW_BOOKINGS")).toBeUndefined();

    TestBed.resetTestingModule();
    await setup(coupon(), ["Coupon.View"]);
    expect(button("COUPONS.DETAILS.VIEW_BOOKINGS")).toBeUndefined();
  });

  it("hides every action for a view-only user", async () => {
    await setup(coupon(), ["Coupon.View"]);

    expect(button("COMMON.EDIT")).toBeUndefined();
    expect(button("COUPONS.STOP")).toBeUndefined();
    expect(button("COMMON.DELETE")).toBeUndefined();
  });

  it("stops the coupon and reloads it", async () => {
    await setup();

    button("COUPONS.STOP")!.click();
    await settle();
    expect(toggled).toEqual([]);
    (
      Array.from(document.querySelectorAll("app-confirm-modal button")).find((b) =>
        b.textContent?.includes("COUPONS.STOP_CONFIRM.CONFIRM"),
      ) as HTMLButtonElement
    ).click();
    await settle();

    expect(toggled).toEqual([14]);
    expect(reads).toBe(2);
  });

  it("offers Resume on a stopped coupon and nothing to toggle on an ended one", async () => {
    await setup(coupon({ status: CouponStatus.Stopped, stoppedAt: "2026-12-02T10:00:00Z" }));
    expect(button("COUPONS.RESUME")).toBeDefined();

    TestBed.resetTestingModule();
    await setup(coupon({ status: CouponStatus.Ended }));
    expect(button("COUPONS.STOP")).toBeUndefined();
    expect(button("COUPONS.RESUME")).toBeUndefined();
  });

  it("disables delete once the coupon was used, and deletes an unused one after asking", async () => {
    await setup();
    expect((button("COMMON.DELETE") as HTMLButtonElement).disabled).toBe(true);

    TestBed.resetTestingModule();
    await setup(coupon({ usedCount: 0 }));
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);

    (button("COMMON.DELETE") as HTMLButtonElement).click();
    await settle();
    expect(el().querySelector('[role="alertdialog"]')).not.toBeNull();

    el().querySelector<HTMLButtonElement>(".dialog__actions app-button:last-child button")!.click();
    await settle();

    expect(deleted).toEqual([[14]]);
    expect(navigate).toHaveBeenCalledWith(["/main/coupons"]);
  });

  it("offers a retry when the coupon can't be loaded", async () => {
    await setup(null);

    expect(el().querySelector("app-failed-state")).not.toBeNull();
  });
});
