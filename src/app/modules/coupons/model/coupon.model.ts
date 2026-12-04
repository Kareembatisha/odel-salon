/**
 * coupon.model.ts — data contracts for the Coupons feature.
 * Mirrors API Contract — Coupons (GET/POST/PUT/PATCH/DELETE /coupons).
 *
 * A coupon is a code the customer types at checkout: a percent or a fixed EGP discount for a date
 * range, limited by branches, booking types, a minimum order and how many times it can be used.
 * Dates are `yyyy-MM-dd` (Cairo, inclusive). The names are for the admin only.
 */

import { BookingType } from "@modules/bookings/model/booking.model";

// ============================================================
// Limits (API contract)
// ============================================================

export const COUPON_CODE_MIN_LENGTH = 3;
export const COUPON_CODE_MAX_LENGTH = 20;
export const COUPON_NAME_MAX_LENGTH = 100;
export const COUPON_PERCENT_MIN = 1;
export const COUPON_PERCENT_MAX = 99;
export const COUPON_AMOUNT_MAX = 100_000;
export const COUPON_LIMIT_MAX = 100_000;

// ============================================================
// Enums
// ============================================================

/** Calculated by the backend from the dates (Cairo), the usage limit and the stop button. */
export enum CouponStatus {
  Active = 0,
  Scheduled = 1,
  Ended = 2,
  LimitReached = 3,
  Stopped = 4,
}

export enum DiscountType {
  /** `discountValue` is 1 – 99 (%); `maxDiscountAmount` can cap it. */
  Percent = 0,
  /** `discountValue` is EGP. */
  FixedAmount = 1,
}

// ============================================================
// Read models
// ============================================================

/** A branch a coupon is limited to (details only — the list only knows `allBranches`). */
export interface CouponBranchRef {
  id: number;
  nameAr: string;
  nameEn: string;
}

/**
 * GET /coupons → data[] (newest start date first).
 *
 * Every optional rule is `null` when it isn't set: no cap, no minimum order, no end date, no
 * usage limit (`perCustomerLimit` null = no limit too).
 */
export interface CouponListItem {
  id: number;
  code: string;
  nameAr: string;
  nameEn: string;
  discountType: DiscountType;
  discountValue: number;
  /** Percent only: the most EGP the coupon takes off. */
  maxDiscountAmount: number | null;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  firstBookingOnly: boolean;
  /** Bookings that used it, except rejected / cancelled / expired ones (a no-show still counts). */
  usedCount: number;
  allBranches: boolean;
  bookingTypes: BookingType[];
  status: CouponStatus;
  /** UTC ISO string, set while the coupon is stopped. */
  stoppedAt: string | null;
}

/** GET /coupons/{id}. `branches` is empty when `allBranches`. */
export interface CouponDetails extends CouponListItem {
  branches: CouponBranchRef[];
  /** `usageLimit - usedCount`; null = no limit. */
  remainingCount: number | null;
  /** EGP the counted bookings got off. */
  totalDiscount: number;
  /** UTC. */
  createdAt: string;
  /** UTC; null = never edited. */
  updatedAt: string | null;
}

/** GET /coupons query (page size defaults to 20, max 100). */
export interface CouponsQuery {
  pageNumber: number;
  pageSize: number;
  /** Matches the code and both names. */
  search?: string;
  /** Sent as a repeated `statuses` key; empty / undefined = every status. */
  statuses?: CouponStatus[];
  /** Coupons usable in that branch (all-branches coupons included). */
  branchId?: number;
}

/** `meta.additionalData` of GET /coupons: the tab counts (follow `branchId`, ignore search / statuses). */
export interface CouponsSummary {
  all: number;
  active: number;
  scheduled: number;
  /** Ended + LimitReached. */
  ended: number;
  stopped: number;
}

// ============================================================
// Write models
// ============================================================

/** POST /coupons and PUT /coupons/{id} take the same body (edit: send every field). */
export interface CouponPayload {
  code: string;
  nameAr: string;
  nameEn: string;
  discountType: DiscountType;
  discountValue: number;
  /** Percent only; ignored (saved as null) for a fixed amount. */
  maxDiscountAmount: number | null;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  firstBookingOnly: boolean;
  allBranches: boolean;
  /** Required (at least one) unless `allBranches`. */
  branchIds: number[];
  /** At least one. */
  bookingTypes: BookingType[];
}

export type CreateCouponPayload = CouponPayload;
export type UpdateCouponPayload = CouponPayload;

/** DELETE /coupons body. */
export interface DeleteCouponsRequest {
  ids: number[];
}
