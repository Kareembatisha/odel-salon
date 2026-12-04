import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MockDb } from "@core/mock/mock-db";
import { NotificationService } from "@core/services/notification.service";
import { BookingStatus } from "@modules/bookings/model/booking.model";
import { CouponPayload, CouponStatus, DiscountType } from "../model/coupon.model";
import { CouponMockRepository } from "./coupon-mock.repository";

const TODAY = "2026-12-03"; // pinned (Cairo date)

describe("CouponMockRepository", () => {
  let repo: CouponMockRepository;
  let db: MockDb;
  let warning: ReturnType<typeof vi.spyOn>;

  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }
  async function failure(obs: Observable<unknown>): Promise<{ status: number }> {
    try {
      await settle(obs);
    } catch (e) {
      return e as { status: number };
    }
    throw new Error("expected the call to fail");
  }

  const list = (q: Partial<Parameters<CouponMockRepository["getCoupons"]>[0]> = {}) =>
    settle(repo.getCoupons({ pageNumber: 1, pageSize: 100, ...q }));
  const byCode = (code: string) => db.coupons.find((c) => c.code === code)!;
  const details = async (id: number) => (await settle(repo.getCouponById(id))).data!;

  const valid = (over: Partial<CouponPayload> = {}): CouponPayload => ({
    code: "NEWCODE",
    nameAr: "كوبون",
    nameEn: "Coupon",
    discountType: DiscountType.Percent,
    discountValue: 10,
    maxDiscountAmount: null,
    minOrderAmount: null,
    startDate: TODAY,
    endDate: null,
    usageLimit: null,
    perCustomerLimit: 1,
    firstBookingOnly: false,
    allBranches: true,
    branchIds: [],
    bookingTypes: [0, 1, 2],
    ...over,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T10:00:00Z`));
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", { COUPONS: { ERRORS: { NOT_FOUND: "not found" } } });
    translate.use("en");
    repo = TestBed.inject(CouponMockRepository);
    db = TestBed.inject(MockDb);
    warning = vi.spyOn(TestBed.inject(NotificationService), "warning");
  });

  afterEach(() => vi.useRealTimers());

  describe("seed", () => {
    it("shows every status: Active ×2, Scheduled, Ended, LimitReached and Stopped", async () => {
      const res = await list();
      const status = (code: string) => res.data!.find((c) => c.code === code)!.status;

      expect(status("SUMMER20")).toBe(CouponStatus.Active);
      expect(status("WELCOME50")).toBe(CouponStatus.Active);
      expect(status("NEWYEAR")).toBe(CouponStatus.Scheduled);
      expect(status("RAMADAN10")).toBe(CouponStatus.Ended);
      expect(status("FLASH100")).toBe(CouponStatus.LimitReached);
      expect(status("VIPONLY")).toBe(CouponStatus.Stopped);
    });

    it("counts the tabs: Ended groups Ended and LimitReached", async () => {
      expect((await list()).meta!.additionalData).toEqual({
        all: 6,
        active: 2,
        scheduled: 1,
        ended: 2,
        stopped: 1,
      });
    });

    it("is newest start date first", async () => {
      expect((await list()).data!.map((c) => c.code)).toEqual([
        "NEWYEAR",
        "FLASH100",
        "SUMMER20",
        "VIPONLY",
        "WELCOME50",
        "RAMADAN10",
      ]);
    });

    it("counts a booking that used a coupon (SUMMER20 has an opening count plus booking 411)", async () => {
      const item = (await list()).data!.find((c) => c.code === "SUMMER20")!;
      expect(item.usedCount).toBe(35 + 1);
    });
  });

  describe("getCoupons", () => {
    it("filters by statuses, and an Ended tab brings both Ended and LimitReached", async () => {
      const ended = await list({ statuses: [CouponStatus.Ended, CouponStatus.LimitReached] });

      expect(ended.data!.map((c) => c.code).sort()).toEqual(["FLASH100", "RAMADAN10"]);
      expect(ended.meta!.totalCount).toBe(2);
    });

    it("searches the code and both names, ignoring case", async () => {
      expect((await list({ search: "sum" })).data!.map((c) => c.code)).toEqual(["SUMMER20"]);
      expect((await list({ search: "WELCOME" })).data!.map((c) => c.code)).toEqual(["WELCOME50"]);
      expect((await list({ search: "رمضان" })).data!.map((c) => c.code)).toEqual(["RAMADAN10"]);
      expect((await list({ search: "zzz" })).data).toEqual([]);
    });

    it("filters by branch, keeping the all-branches coupons, and the tab counts follow it", async () => {
      const branch3 = await list({ branchId: 3 });

      // SUMMER20 is branch 1 only, VIPONLY branches 1 and 2
      expect(branch3.data!.map((c) => c.code)).not.toContain("SUMMER20");
      expect(branch3.data!.map((c) => c.code)).not.toContain("VIPONLY");
      expect(branch3.meta!.additionalData).toMatchObject({ all: 4 });

      expect((await list({ branchId: 1 })).meta!.totalCount).toBe(6);
    });

    it("keeps the tab counts when a status or a search narrows the list", async () => {
      const res = await list({ statuses: [CouponStatus.Stopped], search: "vip" });

      expect(res.data).toHaveLength(1);
      expect(res.meta!.additionalData).toMatchObject({ all: 6, active: 2 });
    });

    it("pages the list", async () => {
      const second = await list({ pageNumber: 2, pageSize: 4 });

      expect(second.data).toHaveLength(2);
      expect(second.meta).toMatchObject({
        currentPage: 2,
        totalPages: 2,
        totalCount: 6,
        hasPreviousPage: true,
        hasNextPage: false,
      });
    });
  });

  describe("getCouponById", () => {
    it("adds the branches, what is left and what it took off", async () => {
      const d = await details(1);

      expect(d.branches.map((b) => b.id)).toEqual([1]);
      expect(d.remainingCount).toBe(200 - 36);
      expect(d.totalDiscount).toBe(1500.5 + db.bookings.find((b) => b.id === 411)!.couponDiscount);
      expect(d.createdAt).toBeTruthy();
    });

    it("has no branches for an all-branches coupon, and no remaining count without a limit", async () => {
      const d = await details(2);

      expect(d.branches).toEqual([]);
      expect(d.remainingCount).toBeNull();
    });

    it("does not count a rejected, cancelled or expired booking", async () => {
      db.bookings.find((b) => b.id === 411)!.status = BookingStatus.Rejected;

      const d = await details(1);
      expect(d.usedCount).toBe(35);
      expect(d.totalDiscount).toBe(1500.5);
    });

    it("answers 404 (status false) for an unknown id", async () => {
      const res = await settle(repo.getCouponById(999));

      expect(res.status).toBe(false);
      expect(res.statusCode).toBe(404);
    });
  });

  describe("createCoupon", () => {
    it("creates it (201), saved in upper case, with the new id", async () => {
      const res = await settle(repo.createCoupon(valid({ code: "newcode" })));

      expect(res.statusCode).toBe(201);
      expect(res.data).toBe(7);
      expect(byCode("NEWCODE").nameEn).toBe("Coupon");
      expect(await details(7)).toMatchObject({ status: CouponStatus.Active, usedCount: 0 });
    });

    it("is Scheduled when it starts later", async () => {
      await settle(repo.createCoupon(valid({ startDate: "2026-12-10" })));

      expect((await details(7)).status).toBe(CouponStatus.Scheduled);
    });

    it("drops the cap for a fixed amount, and the branch ids for every branch", async () => {
      await settle(
        repo.createCoupon(
          valid({
            discountType: DiscountType.FixedAmount,
            discountValue: 30,
            maxDiscountAmount: 50,
            branchIds: [1],
          }),
        ),
      );

      expect(byCode("NEWCODE").maxDiscountAmount).toBeNull();
      expect(byCode("NEWCODE").branchIds).toEqual([]);
    });

    it.each<[string, Partial<CouponPayload>]>([
      ["a code that is taken (any case)", { code: "summer20" }],
      ["a code with a bad character", { code: "NEW-CODE" }],
      ["a code that is too short", { code: "AB" }],
      ["a missing name", { nameEn: "  " }],
      ["a percent of 100", { discountValue: 100 }],
      ["a fixed amount of 0", { discountType: DiscountType.FixedAmount, discountValue: 0 }],
      [
        "a fixed amount with 3 decimals",
        { discountType: DiscountType.FixedAmount, discountValue: 1.234 },
      ],
      [
        "a minimum order not above a fixed discount",
        { discountType: DiscountType.FixedAmount, discountValue: 50, minOrderAmount: 50 },
      ],
      ["a start date in the past", { startDate: "2026-12-02" }],
      ["an end date before the start", { startDate: "2026-12-10", endDate: "2026-12-09" }],
      ["a usage limit of 0", { usageLimit: 0 }],
      ["a per-customer limit over 100,000", { perCustomerLimit: 100001 }],
      ["no branch when it isn't for every branch", { allBranches: false, branchIds: [] }],
      ["a branch that doesn't exist", { allBranches: false, branchIds: [999] }],
      ["no booking type", { bookingTypes: [] }],
    ])("answers 400 for %s", async (_label, over) => {
      const error = await failure(repo.createCoupon(valid(over)));

      expect(error.status).toBe(400);
      expect(warning).toHaveBeenCalled();
      expect(db.coupons).toHaveLength(6); // nothing was added
    });
  });

  describe("updateCoupon", () => {
    it("changes the rules and keeps the code of an unused coupon changeable", async () => {
      await settle(repo.updateCoupon(3, valid({ code: "NEWYEAR2", discountValue: 25 })));

      expect(byCode("NEWYEAR2").discountValue).toBe(25);
      expect(byCode("NEWYEAR2").updatedAt).not.toBeNull();
    });

    it("lets a running coupon keep a start date in the past", async () => {
      await settle(
        repo.updateCoupon(
          1,
          valid({ code: "SUMMER20", startDate: "2026-11-01", allBranches: false, branchIds: [1] }),
        ),
      );

      expect(byCode("SUMMER20").startDate).toBe("2026-11-01");
    });

    it("accepts its own code (the uniqueness check skips itself)", async () => {
      const res = await settle(repo.updateCoupon(1, valid({ code: "summer20" })));

      expect(res.statusCode).toBe(200);
    });

    it("answers 409 for a new code once a booking used it", async () => {
      expect((await failure(repo.updateCoupon(1, valid({ code: "OTHER" })))).status).toBe(409);
      expect(byCode("SUMMER20")).toBeTruthy();
    });

    it("answers 409 for a usage limit below the uses so far, and accepts the number itself", async () => {
      expect(
        (await failure(repo.updateCoupon(1, valid({ code: "SUMMER20", usageLimit: 35 })))).status,
      ).toBe(409);

      const res = await settle(repo.updateCoupon(1, valid({ code: "SUMMER20", usageLimit: 36 })));
      expect(res.statusCode).toBe(200);
    });

    it("does not touch the stopped state", async () => {
      await settle(repo.updateCoupon(6, valid({ code: "VIPONLY" })));

      expect(byCode("VIPONLY").stoppedAt).not.toBeNull();
    });

    it("answers 404 for an unknown id", async () => {
      expect((await failure(repo.updateCoupon(999, valid()))).status).toBe(404);
    });
  });

  describe("toggleCouponStatus", () => {
    it("stops a coupon, then resumes it", async () => {
      await settle(repo.toggleCouponStatus(2));
      expect((await details(2)).status).toBe(CouponStatus.Stopped);

      await settle(repo.toggleCouponStatus(2));
      expect((await details(2)).status).toBe(CouponStatus.Active);
    });

    it("resumes a stopped coupon", async () => {
      await settle(repo.toggleCouponStatus(6));

      expect((await details(6)).status).toBe(CouponStatus.Active);
    });

    it("answers 404 for an unknown id", async () => {
      expect((await failure(repo.toggleCouponStatus(999))).status).toBe(404);
    });
  });

  describe("deleteCoupons", () => {
    it("deletes unused coupons", async () => {
      await settle(repo.deleteCoupons({ ids: [3] }));

      expect(db.coupons.map((c) => c.code)).not.toContain("NEWYEAR");
    });

    it("answers 409 for a coupon that was used, and deletes nothing", async () => {
      const error = await failure(repo.deleteCoupons({ ids: [3, 1] }));

      expect(error.status).toBe(409);
      expect(db.coupons).toHaveLength(6);
    });

    it("answers 404 when any id is unknown (nothing is deleted), and 400 for an empty list", async () => {
      expect((await failure(repo.deleteCoupons({ ids: [3, 999] }))).status).toBe(404);
      expect(db.coupons).toHaveLength(6);

      expect((await failure(repo.deleteCoupons({ ids: [] }))).status).toBe(400);
    });
  });
});
