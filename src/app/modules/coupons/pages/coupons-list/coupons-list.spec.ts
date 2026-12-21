import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, Subject, of, throwError } from "rxjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../../auth/service/auth.service";
import { BranchListItem } from "../../../branches/model/branch.model";
import { BRANCH_REPOSITORY } from "../../../branches/repository/branch.repository";
import {
  CouponDetails,
  CouponListItem,
  CouponStatus,
  CouponsQuery,
  DiscountType,
} from "../../model/coupon.model";
import { COUPON_REPOSITORY } from "../../repository/coupon.repository";
import { CouponsList } from "./coupons-list";

const ALL_PERMS = ["Coupon.View", "Coupon.Create", "Coupon.Edit", "Coupon.Delete"];

function coupon(id: number, over: Partial<CouponListItem> = {}): CouponListItem {
  return {
    id,
    code: `CODE${id}`,
    nameAr: `كوبون ${id}`,
    nameEn: `Coupon ${id}`,
    discountType: DiscountType.Percent,
    discountValue: 20,
    maxDiscountAmount: null,
    minOrderAmount: null,
    startDate: "2026-12-01",
    endDate: "2026-12-31",
    usageLimit: 200,
    perCustomerLimit: 1,
    firstBookingOnly: false,
    usedCount: 0,
    allBranches: true,
    bookingTypes: [0, 1, 2],
    status: CouponStatus.Active,
    stoppedAt: null,
    ...over,
  };
}

function branch(id: number): BranchListItem {
  return {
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
  };
}

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

function response(
  items: CouponListItem[],
  totalCount = items.length,
): ApiResponse<CouponListItem[]> {
  return {
    ...ok(items),
    meta: {
      currentPage: 1,
      pageSize: 10,
      totalPages: Math.max(1, Math.ceil(totalCount / 10)),
      totalCount,
      hasPreviousPage: false,
      hasNextPage: totalCount > 10,
      additionalData: { all: 6, active: 2, scheduled: 1, ended: 2, stopped: 1 },
    },
  };
}

class FakeCouponRepository {
  calls: CouponsQuery[] = [];
  pending: Array<Subject<ApiResponse<CouponListItem[]>>> = [];
  toggled: number[] = [];
  deleted: number[][] = [];
  next: () => Observable<ApiResponse<unknown>> = () => of(ok(null));

  getCoupons(q: CouponsQuery) {
    this.calls.push(q);
    const s = new Subject<ApiResponse<CouponListItem[]>>();
    this.pending.push(s);
    return s;
  }
  getCouponById() {
    return of(ok({} as CouponDetails));
  }
  createCoupon() {
    return of(ok(7));
  }
  updateCoupon() {
    return this.next() as Observable<ApiResponse<null>>;
  }
  toggleCouponStatus(id: number) {
    this.toggled.push(id);
    return this.next() as Observable<ApiResponse<null>>;
  }
  deleteCoupons(p: { ids: number[] }) {
    this.deleted.push(p.ids);
    return this.next() as Observable<ApiResponse<null>>;
  }
  get last() {
    return this.pending[this.pending.length - 1];
  }
  resolve(res: ApiResponse<CouponListItem[]>) {
    this.last.next(res);
    this.last.complete();
  }
}

describe("CouponsList", () => {
  let repo: FakeCouponRepository;
  let fixture: ComponentFixture<CouponsList>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? "";
  const rows = () =>
    Array.from(
      el().querySelectorAll<HTMLElement>("table tbody tr.dt__row:not(.dt__row--skeleton)"),
    );
  const tabs = () => Array.from(el().querySelectorAll<HTMLElement>("app-tabs [role=tab]"));
  const rowButton = (row: HTMLElement, label: string) =>
    row.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const rowCheck = (row: HTMLElement) =>
    row.querySelector<HTMLInputElement>('input[type="checkbox"]');
  const dialog = () => el().querySelector('[role="alertdialog"]');
  const confirmButton = () =>
    el().querySelector<HTMLButtonElement>(".dialog__actions app-button:last-child button")!;

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function setup(perms: string[] = ["Coupon.View"]) {
    repo = new FakeCouponRepository();
    const permissions = new Set(perms);
    TestBed.configureTestingModule({
      imports: [CouponsList, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: COUPON_REPOSITORY, useValue: repo },
        {
          provide: BRANCH_REPOSITORY,
          useValue: { getBranches: () => of({ ...ok([branch(3), branch(5)]), meta: null }) },
        },
        { provide: AuthService, useValue: { hasPermission: (p: string) => permissions.has(p) } },
      ],
    });
    TestBed.inject(TranslateService).use("en");
    fixture = TestBed.createComponent(CouponsList);
    await settle();
  }

  async function setupWithRows(perms: string[], items: CouponListItem[] = [coupon(1), coupon(2)]) {
    await setup(perms);
    repo.resolve(response(items));
    await settle();
  }

  afterEach(() => localStorage.clear());

  describe("loading and data", () => {
    it("requests page 1 (10 rows) with no filters, on the All tab, with skeleton rows meanwhile", async () => {
      await setup();

      expect(repo.calls).toHaveLength(1);
      expect(repo.calls[0]).toEqual({ pageNumber: 1, pageSize: 10, statuses: undefined });
      expect(el().querySelectorAll(".dt__row--skeleton").length).toBeGreaterThan(0);
    });

    it("renders a row per coupon: code, name, discount, dates, usage and status", async () => {
      await setupWithRows(
        ["Coupon.View"],
        [coupon(1, { code: "SUMMER20", nameEn: "Summer", usedCount: 37, usageLimit: 200 })],
      );
      const row = rows()[0].textContent ?? "";

      expect(row).toContain("SUMMER20");
      expect(row).toContain("Summer");
      expect(row).toContain("20%");
      expect(row).toContain("37 / 200");
      expect(row).toContain("COUPONS.STATUS.ACTIVE");
    });

    it("shows a fixed amount as money, the cap of a capped percent, and 'no limit'", async () => {
      await setupWithRows(
        ["Coupon.View"],
        [
          coupon(1, { discountType: DiscountType.FixedAmount, discountValue: 30 }),
          coupon(2, { maxDiscountAmount: 50 }),
          coupon(3, { usageLimit: null, endDate: null, usedCount: 4 }),
        ],
      );

      expect(rows()[0].textContent).toContain("30");
      expect(rows()[1].textContent).toContain("COUPONS.UP_TO");
      expect(rows()[2].textContent).toContain("COUPONS.NO_LIMIT");
    });

    it("labels the Limit reached status on its own", async () => {
      await setupWithRows(["Coupon.View"], [coupon(1, { status: CouponStatus.LimitReached })]);

      expect(rows()[0].textContent).toContain("COUPONS.STATUS.LIMIT_REACHED");
    });

    it("shows the empty state, and a different one when a filter hides everything", async () => {
      await setupWithRows(["Coupon.View"], []);
      expect(text()).toContain("COUPONS.EMPTY_TITLE");

      tabs()[1].click();
      await settle();
      repo.resolve(response([]));
      await settle();
      expect(text()).toContain("COUPONS.NO_RESULTS_TITLE");
    });

    it("offers a retry when the first load fails", async () => {
      await setup();
      repo.last.error(new Error("down"));
      await settle();

      expect(el().querySelector("app-failed-state")).not.toBeNull();
    });
  });

  describe("tabs", () => {
    it("shows the five tabs with their counts once the first response is in", async () => {
      await setup();
      expect(tabs().every((t) => !/\d/.test(t.textContent ?? ""))).toBe(true); // no zeros before the data

      repo.resolve(response([coupon(1)]));
      await settle();

      expect(tabs().map((t) => t.textContent?.replace(/\s+/g, ""))).toEqual([
        "COUPONS.TABS.ALL6",
        "COUPONS.TABS.ACTIVE2",
        "COUPONS.TABS.SCHEDULED1",
        "COUPONS.TABS.ENDED2",
        "COUPONS.TABS.STOPPED1",
      ]);
    });

    it("sends the statuses of the tab: Ended brings Ended and LimitReached", async () => {
      await setupWithRows(["Coupon.View"]);

      tabs()[3].click();
      await settle();

      expect(repo.calls.at(-1)).toEqual({
        pageNumber: 1,
        pageSize: 10,
        statuses: [CouponStatus.Ended, CouponStatus.LimitReached],
      });
    });
  });

  describe("filters", () => {
    it("filters by branch, and 'All branches' clears it", async () => {
      await setupWithRows(["Coupon.View"]);
      const select = el().querySelector<HTMLSelectElement>("app-filter-select select")!;

      select.value = "3";
      select.dispatchEvent(new Event("change"));
      await settle();
      expect(repo.calls.at(-1)).toMatchObject({ branchId: 3, pageNumber: 1 });

      select.value = "";
      select.dispatchEvent(new Event("change"));
      await settle();
      expect(repo.calls.at(-1)?.branchId).toBeUndefined();
    });
  });

  describe("permissions", () => {
    it("hides New and every action for a view-only user", async () => {
      await setupWithRows(["Coupon.View"]);

      expect(el().querySelector("app-page-header app-button")).toBeNull();
      expect(rows()[0].querySelector(".row-actions button, .row-actions a")).toBeNull();
      expect(rowCheck(rows()[0])).toBeNull();
    });

    it("shows New with Coupon.Create", async () => {
      await setupWithRows(["Coupon.View", "Coupon.Create"]);

      expect(el().querySelector("app-page-header app-button")).not.toBeNull();
    });

    it("shows only the quick stop / resume with Coupon.Edit (edit and delete live on the details page)", async () => {
      await setupWithRows(["Coupon.View", "Coupon.Edit"]);

      expect(rowButton(rows()[0], "COUPONS.STOP_LABEL")).not.toBeNull();
      expect(rowButton(rows()[0], "COUPONS.EDIT_LABEL")).toBeNull();
      expect(rowButton(rows()[0], "COUPONS.DELETE_LABEL")).toBeNull();
    });
  });

  describe("stop and resume", () => {
    it("stops an active coupon from its row", async () => {
      await setupWithRows(ALL_PERMS);

      rowButton(rows()[0], "COUPONS.STOP_LABEL")!.click();
      await settle();
      expect(repo.toggled).toEqual([]);
      (
        Array.from(document.querySelectorAll("app-confirm-modal button")).find((b) =>
          b.textContent?.includes("COUPONS.STOP_CONFIRM.CONFIRM"),
        ) as HTMLButtonElement
      ).click();
      await settle();

      expect(repo.toggled).toEqual([1]);
    });

    it("offers Resume on a stopped coupon, and nothing on an ended one", async () => {
      await setupWithRows(ALL_PERMS, [
        coupon(1, { status: CouponStatus.Stopped, stoppedAt: "2026-12-02T10:00:00Z" }),
        coupon(2, { status: CouponStatus.Ended }),
      ]);

      expect(rowButton(rows()[0], "COUPONS.RESUME_LABEL")).not.toBeNull();
      expect(rowButton(rows()[1], "COUPONS.STOP_LABEL")).toBeNull();
      expect(rowButton(rows()[1], "COUPONS.RESUME_LABEL")).toBeNull();
    });
  });

  describe("delete", () => {
    it("can't select a coupon that was used, so it can't be bulk-deleted", async () => {
      await setupWithRows(ALL_PERMS, [coupon(1, { usedCount: 37 }), coupon(2)]);

      expect(rowCheck(rows()[0])!.disabled).toBe(true);
      expect(rowCheck(rows()[1])!.disabled).toBe(false);
    });

    it("asks first, then deletes the selected coupon and reloads", async () => {
      await setupWithRows(ALL_PERMS);

      rowCheck(rows()[1])!.click();
      await settle();
      el().querySelector<HTMLButtonElement>(".bulk app-button:last-child button")!.click();
      await settle();
      expect(dialog()).not.toBeNull();
      expect(repo.deleted).toEqual([]);

      confirmButton().click();
      await settle();

      expect(repo.deleted).toEqual([[2]]);
      expect(dialog()).toBeNull();
      expect(repo.calls.length).toBeGreaterThan(1);
    });

    it("keeps the dialog open when the delete fails", async () => {
      await setupWithRows(ALL_PERMS);
      repo.next = () => throwError(() => new Error("409"));

      rowCheck(rows()[1])!.click();
      await settle();
      el().querySelector<HTMLButtonElement>(".bulk app-button:last-child button")!.click();
      await settle();
      confirmButton().click();
      await settle();

      expect(dialog()).not.toBeNull();
    });

    it("deletes the selected coupons together", async () => {
      await setupWithRows(ALL_PERMS);

      for (const row of rows()) {
        rowCheck(row)!.click();
      }
      await settle();
      expect(el().querySelector(".bulk")).not.toBeNull();

      el().querySelector<HTMLButtonElement>(".bulk app-button:last-child button")!.click();
      await settle();
      confirmButton().click();
      await settle();

      expect(repo.deleted).toEqual([[1, 2]]);
    });
  });

  describe("navigation", () => {
    it("opens the coupon's details when its row is clicked", async () => {
      await setupWithRows(["Coupon.View"]);
      const navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);

      rows()[1].click();
      await settle();

      expect(navigate).toHaveBeenCalledWith(["/main/coupons", 2]);
    });
  });
});
