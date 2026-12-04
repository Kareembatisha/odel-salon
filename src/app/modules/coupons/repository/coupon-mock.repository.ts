import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Observable } from "rxjs";

import { MockCoupon, MockDb } from "@core/mock/mock-db";
import { couponStatusOf, couponUsage } from "@core/mock/mock-coupons";
import {
  mockFail,
  mockInvalid,
  mockNotFoundBody,
  mockReply,
  mockReplyWithMeta,
} from "@core/mock/mock-responses";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { BookingType } from "@modules/bookings/model/booking.model";
import { cairoToday, isValidDate } from "../../offers/utils/offer-dates.util";
import {
  COUPON_AMOUNT_MAX,
  COUPON_CODE_MAX_LENGTH,
  COUPON_CODE_MIN_LENGTH,
  COUPON_LIMIT_MAX,
  COUPON_NAME_MAX_LENGTH,
  COUPON_PERCENT_MAX,
  COUPON_PERCENT_MIN,
  CouponDetails,
  CouponListItem,
  CouponPayload,
  CouponStatus,
  CouponsQuery,
  CouponsSummary,
  CreateCouponPayload,
  DeleteCouponsRequest,
  DiscountType,
  UpdateCouponPayload,
} from "../model/coupon.model";
import { ICouponRepository } from "./coupon.repository";

/** A rule that failed: the API field (shown in the toast) and the i18n key of the message. */
interface Problem {
  field: string;
  key: string;
}

const BOOKING_TYPES: readonly number[] = [BookingType.Regular, BookingType.Vip, BookingType.Home];

/** Up to 2 decimals (EGP). */
const hasAtMostTwoDecimals = (n: number): boolean => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

/**
 * In-memory implementation of {@link ICouponRepository}.
 *
 * Reads from and writes to the shared {@link MockDb}. Only the rules are stored; the status, the
 * use count, `remainingCount` and `totalDiscount` are worked out on every read from the stop
 * button, today's Cairo date and the bookings that used the coupon, like the real API. It enforces
 * the same rules as the backend: a unique 3 – 20 letters / digits code (saved in upper case), a
 * percent of 1 – 99 or a fixed amount, a cap for percent only, a minimum order (above the discount
 * for a fixed amount), a start date of today or later (create only), an end date on or after the
 * start, limits of 1 – 100,000, existing branches unless `allBranches`, and at least one booking
 * type. 409 for a code change or a limit below the uses once a booking used it, and for deleting a
 * used coupon.
 */
@Injectable({ providedIn: "root" })
export class CouponMockRepository implements ICouponRepository {
  private readonly db = inject(MockDb);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);

  // ----------------------------------------------------------
  // Read Operations
  // ----------------------------------------------------------

  /**
   * Coupons filtered by code / names, statuses and branch, newest start date first. The tab
   * counts follow `branchId` and ignore search and statuses.
   */
  getCoupons(q: CouponsQuery): Observable<ApiResponse<CouponListItem[]>> {
    const today = cairoToday();
    const term = (q.search ?? "").trim().toLowerCase();

    const usable = this.db.coupons
      .filter((c) => q.branchId === undefined || c.allBranches || c.branchIds.includes(q.branchId))
      .map((c) => this.toListItem(c, today));

    const all = usable
      .filter(
        (c) =>
          (!q.statuses?.length || q.statuses.includes(c.status)) &&
          (!term ||
            c.code.toLowerCase().includes(term) ||
            c.nameAr.toLowerCase().includes(term) ||
            c.nameEn.toLowerCase().includes(term)),
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.id - a.id);

    const count = (...statuses: CouponStatus[]) =>
      usable.filter((c) => statuses.includes(c.status)).length;
    const summary: CouponsSummary = {
      all: usable.length,
      active: count(CouponStatus.Active),
      scheduled: count(CouponStatus.Scheduled),
      ended: count(CouponStatus.Ended, CouponStatus.LimitReached),
      stopped: count(CouponStatus.Stopped),
    };

    const start = (q.pageNumber - 1) * q.pageSize;
    const totalPages = Math.max(1, Math.ceil(all.length / q.pageSize));

    return mockReplyWithMeta(all.slice(start, start + q.pageSize), {
      currentPage: q.pageNumber,
      pageSize: q.pageSize,
      totalPages,
      totalCount: all.length,
      hasPreviousPage: q.pageNumber > 1,
      hasNextPage: q.pageNumber < totalPages,
      additionalData: { ...summary },
    });
  }

  /** Responds with a `404` payload (`status: false`) when the id does not exist. */
  getCouponById(id: number): Observable<ApiResponse<CouponDetails>> {
    const coupon = this.db.coupons.find((c) => c.id === id);
    if (!coupon) return mockNotFoundBody(this.translate.instant("COUPONS.ERRORS.NOT_FOUND"));

    const item = this.toListItem(coupon, cairoToday());
    const usage = couponUsage(coupon, this.db.bookings);

    return mockReply<CouponDetails>({
      ...item,
      branches: coupon.allBranches
        ? []
        : this.db.branches
            .filter((b) => coupon.branchIds.includes(b.id))
            .map((b) => ({ id: b.id, nameAr: b.nameAr, nameEn: b.nameEn })),
      remainingCount:
        coupon.usageLimit === null ? null : Math.max(0, coupon.usageLimit - usage.usedCount),
      totalDiscount: usage.totalDiscount,
      createdAt: coupon.createdAt,
      updatedAt: coupon.updatedAt,
    });
  }

  // ----------------------------------------------------------
  // Write Operations
  // ----------------------------------------------------------

  /** Create a coupon (Scheduled when it starts later). 400 when any rule fails. */
  createCoupon(payload: CreateCouponPayload): Observable<ApiResponse<number>> {
    const problem = this.validate(payload, null);
    if (problem) return this.invalid(problem);

    const id = this.db.nextCouponId++;
    this.db.coupons.push({
      ...this.fieldsOf(payload),
      id,
      stoppedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: null,
      openingUsedCount: 0,
      openingDiscount: 0,
    });

    return mockReply(id, "Coupon Created Successfully", 201);
  }

  /**
   * Same rules as create — the start date may be in the past here. 409 when the code changes after
   * a booking used it, or when the usage limit goes below the uses. Stop / resume is not part of it.
   */
  updateCoupon(id: number, payload: UpdateCouponPayload): Observable<ApiResponse<null>> {
    const coupon = this.db.coupons.find((c) => c.id === id);
    if (!coupon) return this.notFound();

    const problem = this.validate(payload, coupon);
    if (problem) return this.invalid(problem);

    const used = couponUsage(coupon, this.db.bookings).usedCount;
    if (used > 0 && payload.code.trim().toUpperCase() !== coupon.code) {
      return this.conflict("COUPONS.ERRORS.CODE_LOCKED");
    }
    if (payload.usageLimit !== null && payload.usageLimit < used) {
      return this.conflict("COUPONS.ERRORS.LIMIT_BELOW_USED", { count: used });
    }

    Object.assign(coupon, this.fieldsOf(payload), { updatedAt: new Date().toISOString() });
    return mockReply(null, "Coupon Updated Successfully");
  }

  /** Stop a coupon (refused at checkout at once) or resume a stopped one. */
  toggleCouponStatus(id: number): Observable<ApiResponse<null>> {
    const coupon = this.db.coupons.find((c) => c.id === id);
    if (!coupon) return this.notFound();

    coupon.stoppedAt = coupon.stoppedAt === null ? new Date().toISOString() : null;
    coupon.updatedAt = new Date().toISOString();
    return mockReply(null, "Coupon Updated Successfully");
  }

  /**
   * Bulk delete, all-or-nothing: an empty list is a 400, an unknown id a 404, and a coupon that
   * a booking used a 409 ("stop it instead") — nothing is deleted in any of those cases.
   */
  deleteCoupons(payload: DeleteCouponsRequest): Observable<ApiResponse<null>> {
    if (!payload.ids.length) {
      return this.invalid({ field: "CouponIds", key: "COUPONS.ERRORS.IDS_REQUIRED" });
    }

    const found = payload.ids.map((id) => this.db.coupons.find((c) => c.id === id));
    if (found.some((c) => !c)) return this.notFound();

    for (const coupon of found as MockCoupon[]) {
      const used = couponUsage(coupon, this.db.bookings).usedCount;
      if (used > 0) {
        return this.conflict("COUPONS.ERRORS.DELETE_USED", { code: coupon.code, count: used });
      }
    }

    this.db.coupons = this.db.coupons.filter((c) => !payload.ids.includes(c.id));
    return mockReply(null, "Coupon Deleted Successfully");
  }

  // ----------------------------------------------------------
  // Business rules
  // ----------------------------------------------------------

  /** First rule `payload` breaks, in form order, or `null`. `existing` = the coupon being edited. */
  private validate(payload: CouponPayload, existing: MockCoupon | null): Problem | null {
    const code = payload.code.trim();
    if (!code) return { field: "Code", key: "COUPONS.ERRORS.CODE_REQUIRED" };
    if (
      !/^[A-Za-z0-9]+$/.test(code) ||
      code.length < COUPON_CODE_MIN_LENGTH ||
      code.length > COUPON_CODE_MAX_LENGTH
    ) {
      return { field: "Code", key: "COUPONS.ERRORS.CODE_FORMAT" };
    }
    const taken = this.db.coupons.some(
      (c) => c.id !== existing?.id && c.code.toLowerCase() === code.toLowerCase(),
    );
    if (taken) return { field: "Code", key: "COUPONS.ERRORS.CODE_TAKEN" };

    for (const [field, raw] of [
      ["NameAr", payload.nameAr],
      ["NameEn", payload.nameEn],
    ] as const) {
      const name = raw.trim();
      if (!name) return { field, key: "COUPONS.ERRORS.NAME_REQUIRED" };
      if (name.length > COUPON_NAME_MAX_LENGTH)
        return { field, key: "COUPONS.ERRORS.NAME_TOO_LONG" };
    }

    const isPercent = payload.discountType === DiscountType.Percent;
    if (!isPercent && payload.discountType !== DiscountType.FixedAmount) {
      return { field: "DiscountType", key: "COUPONS.ERRORS.TYPE_INVALID" };
    }
    const value = payload.discountValue;
    if (isPercent) {
      if (!Number.isFinite(value) || value < COUPON_PERCENT_MIN || value > COUPON_PERCENT_MAX) {
        return { field: "DiscountValue", key: "COUPONS.ERRORS.PERCENT_RANGE" };
      }
    } else if (
      !Number.isFinite(value) ||
      value <= 0 ||
      value > COUPON_AMOUNT_MAX ||
      !hasAtMostTwoDecimals(value)
    ) {
      return { field: "DiscountValue", key: "COUPONS.ERRORS.AMOUNT_RANGE" };
    }

    const cap = payload.maxDiscountAmount;
    if (
      isPercent &&
      cap !== null &&
      (cap <= 0 || cap > COUPON_AMOUNT_MAX || !hasAtMostTwoDecimals(cap))
    ) {
      return { field: "MaxDiscountAmount", key: "COUPONS.ERRORS.CAP_RANGE" };
    }

    const min = payload.minOrderAmount;
    if (min !== null) {
      if (min <= 0 || min > COUPON_AMOUNT_MAX || !hasAtMostTwoDecimals(min)) {
        return { field: "MinOrderAmount", key: "COUPONS.ERRORS.MIN_ORDER_RANGE" };
      }
      if (!isPercent && min <= value) {
        return { field: "MinOrderAmount", key: "COUPONS.ERRORS.MIN_ORDER_FIXED" };
      }
    }

    if (!isValidDate(payload.startDate)) {
      return { field: "StartDate", key: "COUPONS.ERRORS.START_INVALID" };
    }
    if (!existing && payload.startDate < cairoToday()) {
      return { field: "StartDate", key: "COUPONS.ERRORS.START_PAST" };
    }
    if (payload.endDate !== null) {
      if (!isValidDate(payload.endDate))
        return { field: "EndDate", key: "COUPONS.ERRORS.END_INVALID" };
      if (payload.endDate < payload.startDate) {
        return { field: "EndDate", key: "COUPONS.ERRORS.END_BEFORE_START" };
      }
    }

    for (const [field, limit] of [
      ["UsageLimit", payload.usageLimit],
      ["PerCustomerLimit", payload.perCustomerLimit],
    ] as const) {
      if (limit !== null && (!Number.isInteger(limit) || limit < 1 || limit > COUPON_LIMIT_MAX)) {
        return { field, key: "COUPONS.ERRORS.LIMIT_RANGE" };
      }
    }

    if (!payload.allBranches) {
      if (!payload.branchIds.length)
        return { field: "BranchIds", key: "COUPONS.ERRORS.BRANCHES_REQUIRED" };
      if (payload.branchIds.some((id) => !this.db.branches.some((b) => b.id === id))) {
        return { field: "BranchIds", key: "COUPONS.ERRORS.BRANCH_NOT_FOUND" };
      }
    }

    if (
      !payload.bookingTypes.length ||
      payload.bookingTypes.some((t) => !BOOKING_TYPES.includes(t))
    ) {
      return { field: "BookingTypes", key: "COUPONS.ERRORS.TYPES_REQUIRED" };
    }
    return null;
  }

  /** What is stored of a payload: the code in upper case, no cap for a fixed amount, no branches for "all". */
  private fieldsOf(
    p: CouponPayload,
  ): Omit<
    MockCoupon,
    "id" | "stoppedAt" | "createdAt" | "updatedAt" | "openingUsedCount" | "openingDiscount"
  > {
    return {
      code: p.code.trim().toUpperCase(),
      nameAr: p.nameAr.trim(),
      nameEn: p.nameEn.trim(),
      discountType: p.discountType,
      discountValue: p.discountValue,
      maxDiscountAmount: p.discountType === DiscountType.Percent ? p.maxDiscountAmount : null,
      minOrderAmount: p.minOrderAmount,
      startDate: p.startDate,
      endDate: p.endDate,
      usageLimit: p.usageLimit,
      perCustomerLimit: p.perCustomerLimit,
      firstBookingOnly: p.firstBookingOnly,
      allBranches: p.allBranches,
      branchIds: p.allBranches ? [] : [...new Set(p.branchIds)],
      bookingTypes: [...new Set(p.bookingTypes)].sort((a, b) => a - b),
    };
  }

  // ----------------------------------------------------------
  // Mapping and responses
  // ----------------------------------------------------------

  private toListItem(c: MockCoupon, today: string): CouponListItem {
    return {
      id: c.id,
      code: c.code,
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      discountType: c.discountType,
      discountValue: c.discountValue,
      maxDiscountAmount: c.maxDiscountAmount,
      minOrderAmount: c.minOrderAmount,
      startDate: c.startDate,
      endDate: c.endDate,
      usageLimit: c.usageLimit,
      perCustomerLimit: c.perCustomerLimit,
      firstBookingOnly: c.firstBookingOnly,
      usedCount: couponUsage(c, this.db.bookings).usedCount,
      allBranches: c.allBranches,
      bookingTypes: [...c.bookingTypes],
      status: couponStatusOf(c, this.db.bookings, today),
      stoppedAt: c.stoppedAt,
    };
  }

  private invalid({ field, key }: Problem): Observable<never> {
    return mockInvalid(this.notify, field, key);
  }

  private notFound(): Observable<never> {
    return mockFail(this.notify, this.translate.instant("COUPONS.ERRORS.NOT_FOUND"), 404);
  }

  private conflict(key: string, params?: object): Observable<never> {
    return mockFail(this.notify, this.translate.instant(key, params), 409);
  }
}
