import { TestBed } from "@angular/core/testing";
import { Observable, firstValueFrom, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  CouponListItem,
  CouponPayload,
  CouponStatus,
  CouponsQuery,
  DiscountType,
} from "../model/coupon.model";
import { COUPON_REPOSITORY } from "../repository/coupon.repository";
import { CouponsService } from "./coupons.service";

const coupon = (id: number, over: Partial<CouponListItem> = {}): CouponListItem => ({
  id,
  code: `CODE${id}`,
  nameAr: "ع",
  nameEn: "En",
  discountType: DiscountType.Percent,
  discountValue: 10,
  maxDiscountAmount: null,
  minOrderAmount: null,
  startDate: "2026-12-01",
  endDate: null,
  usageLimit: null,
  perCustomerLimit: 1,
  firstBookingOnly: false,
  usedCount: 0,
  allBranches: true,
  bookingTypes: [0, 1, 2],
  status: CouponStatus.Active,
  stoppedAt: null,
  ...over,
});

const ok = <T>(data: T, over: Partial<ApiResponse<T>> = {}): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
  ...over,
});

const body: CouponPayload = {
  code: "NEW",
  nameAr: "ع",
  nameEn: "En",
  discountType: DiscountType.Percent,
  discountValue: 10,
  maxDiscountAmount: null,
  minOrderAmount: null,
  startDate: "2026-12-03",
  endDate: null,
  usageLimit: null,
  perCustomerLimit: 1,
  firstBookingOnly: false,
  allBranches: true,
  branchIds: [],
  bookingTypes: [0],
};

describe("CouponsService", () => {
  let service: CouponsService;
  let queries: CouponsQuery[];
  let rows: CouponListItem[];
  let respond: () => Observable<ApiResponse<CouponListItem[]>>;
  let repo: Record<string, ReturnType<typeof vi.fn> | ((...a: never[]) => unknown)>;
  let success: ReturnType<typeof vi.fn>;

  const meta = (totalCount: number, extra: Record<string, number> = {}) => ({
    currentPage: 1,
    pageSize: 10,
    totalPages: 1,
    totalCount,
    hasPreviousPage: false,
    hasNextPage: false,
    additionalData: { all: 6, active: 2, scheduled: 1, ended: 2, stopped: 1, ...extra },
  });

  beforeEach(() => {
    queries = [];
    rows = [coupon(1), coupon(2)];
    respond = () => of(ok(rows, { meta: meta(rows.length) }));
    success = vi.fn();
    repo = {
      getCoupons: (q: CouponsQuery) => {
        queries.push(q);
        return respond();
      },
      getCouponById: vi.fn(() => of(ok(coupon(1)))),
      createCoupon: vi.fn(() => of(ok(7, { statusCode: 201 }))),
      updateCoupon: vi.fn(() => of(ok(null))),
      toggleCouponStatus: vi.fn(() => of(ok(null))),
      deleteCoupons: vi.fn(() => of(ok(null))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: COUPON_REPOSITORY, useValue: repo },
        { provide: NotificationService, useValue: { success, warning: vi.fn() } },
      ],
    });
    service = TestBed.inject(CouponsService);
  });

  describe("listing", () => {
    it("opens on All, page 1, with no search and no branch", () => {
      service.initialize();

      expect(queries.at(-1)).toEqual({ pageNumber: 1, pageSize: 10, statuses: undefined });
      expect(service.coupons()).toEqual(rows);
      expect(service.tab()).toBe("all");
      expect(service.loading()).toBe(false);
    });

    it("reads the tab counts from the meta", () => {
      service.initialize();

      expect(service.summary()).toEqual({ all: 6, active: 2, scheduled: 1, ended: 2, stopped: 1 });
    });

    it("sends the statuses of a tab and starts again from page 1", () => {
      service.initialize();
      service.setPage(3);
      service.setTab("ended");

      expect(queries.at(-1)).toMatchObject({
        pageNumber: 1,
        statuses: [CouponStatus.Ended, CouponStatus.LimitReached],
      });
      expect(service.tab()).toBe("ended");
    });

    it("does nothing when the current tab is clicked again", () => {
      service.initialize();
      const calls = queries.length;

      service.setTab("all");

      expect(queries).toHaveLength(calls);
    });

    it("searches (trimmed, empty clears it) and filters by branch, both from page 1", () => {
      service.initialize();
      service.setPage(2);

      service.setSearch("  sum ");
      expect(queries.at(-1)).toMatchObject({ search: "sum", pageNumber: 1 });

      service.setBranch(3);
      expect(queries.at(-1)).toMatchObject({ search: "sum", branchId: 3, pageNumber: 1 });

      service.setSearch("");
      service.setBranch(undefined);
      expect(queries.at(-1)?.search).toBeUndefined();
      expect(queries.at(-1)?.branchId).toBeUndefined();
    });

    it("keeps the rows and flags the error when a later load fails", () => {
      service.initialize();
      respond = () => throwError(() => new Error("down"));

      service.load();

      expect(service.hasError()).toBe(true);
      expect(service.coupons()).toEqual(rows);
      expect(service.loading()).toBe(false);
    });

    it("initialize forgets an earlier visit's tab and filters", () => {
      service.initialize();
      service.setTab("stopped");
      service.setSearch("x");

      service.initialize();

      expect(service.tab()).toBe("all");
      expect(queries.at(-1)).toEqual({ pageNumber: 1, pageSize: 10, statuses: undefined });
    });
  });

  describe("details", () => {
    it("gives the coupon, or null when it can't be read", async () => {
      expect((await firstValueFrom(service.getCoupon(1)))?.id).toBe(1);

      (repo["getCouponById"] as ReturnType<typeof vi.fn>).mockReturnValue(
        throwError(() => new Error("x")),
      );
      expect(await firstValueFrom(service.getCoupon(1))).toBeNull();

      (repo["getCouponById"] as ReturnType<typeof vi.fn>).mockReturnValue(
        of(ok(null, { status: false })),
      );
      expect(await firstValueFrom(service.getCoupon(1))).toBeNull();
    });
  });

  describe("mutations", () => {
    it("creates a coupon, toasts, and reloads the list", async () => {
      service.initialize();
      const calls = queries.length;

      expect(await firstValueFrom(service.createCoupon(body))).toBe(7);

      expect(success).toHaveBeenCalledWith("COUPONS.CREATED");
      expect(queries.length).toBe(calls + 1);
    });

    it("updates a coupon with its id and the full body", async () => {
      expect(await firstValueFrom(service.updateCoupon(7, body))).toBe(true);

      expect(repo["updateCoupon"]).toHaveBeenCalledWith(7, body);
      expect(success).toHaveBeenCalledWith("COUPONS.UPDATED");
    });

    it("says 'stopped' when it stops a coupon and 'resumed' when it resumes one", async () => {
      await firstValueFrom(service.toggleStatus({ id: 1, status: CouponStatus.Active }));
      expect(success).toHaveBeenLastCalledWith("COUPONS.STOPPED");

      await firstValueFrom(service.toggleStatus({ id: 1, status: CouponStatus.Stopped }));
      expect(success).toHaveBeenLastCalledWith("COUPONS.RESUMED");
    });

    it("deletes with { ids } and reloads", async () => {
      service.initialize();
      const calls = queries.length;

      expect(await firstValueFrom(service.remove([1, 2]))).toBe(true);

      expect(repo["deleteCoupons"]).toHaveBeenCalledWith({ ids: [1, 2] });
      expect(success).toHaveBeenCalledWith("COUPONS.DELETED_MANY");
      expect(queries.length).toBe(calls + 1);
    });

    it("steps back a page when a delete empties the current one", async () => {
      rows = [coupon(1)];
      respond = () => of(ok(rows, { meta: { ...meta(11), currentPage: 2, totalPages: 2 } }));
      service.initialize();
      service.setPage(2);

      await firstValueFrom(service.remove([1]));

      expect(queries.at(-1)?.pageNumber).toBe(1);
    });

    it("turns a failure into null / false, without a toast or a reload", async () => {
      service.initialize();
      const calls = queries.length;
      for (const name of ["createCoupon", "updateCoupon", "toggleCouponStatus", "deleteCoupons"]) {
        (repo[name] as ReturnType<typeof vi.fn>).mockReturnValue(
          throwError(() => new Error("409")),
        );
      }

      expect(await firstValueFrom(service.createCoupon(body))).toBeNull();
      expect(await firstValueFrom(service.updateCoupon(1, body))).toBe(false);
      expect(
        await firstValueFrom(service.toggleStatus({ id: 1, status: CouponStatus.Active })),
      ).toBe(false);
      expect(await firstValueFrom(service.remove([1]))).toBe(false);

      expect(success).not.toHaveBeenCalled();
      expect(queries).toHaveLength(calls);
      expect(service.saving()).toBe(false);
    });

    it("treats a status:false body as a failure", async () => {
      (repo["updateCoupon"] as ReturnType<typeof vi.fn>).mockReturnValue(
        of(ok(null, { status: false })),
      );

      expect(await firstValueFrom(service.updateCoupon(1, body))).toBe(false);
      expect(success).not.toHaveBeenCalled();
    });

    it("is saving while a mutation runs", () => {
      let release!: (v: ApiResponse<null>) => void;
      (repo["toggleCouponStatus"] as ReturnType<typeof vi.fn>).mockReturnValue(
        new Observable<ApiResponse<null>>((s) => {
          release = (v) => {
            s.next(v);
            s.complete();
          };
        }),
      );

      service.toggleStatus({ id: 1, status: CouponStatus.Active }).subscribe();
      expect(service.saving()).toBe(true);

      release(ok(null));
      expect(service.saving()).toBe(false);
    });
  });
});
