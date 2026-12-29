/**
 * coupon.schema.ts
 *
 * Runtime shape of the two coupon reads (GET /coupons, GET /coupons/{id}). The matching types
 * in `coupon.model.ts` are derived from these, so the shape is written once.
 */
import * as z from "zod/mini";

import { BookingType } from "@modules/bookings/model/booking.model";
import { CouponStatus, DiscountType } from "./coupon.model";

/** A branch a coupon is limited to (details only — the list only knows `allBranches`). */
export const CouponBranchRefSchema = z.object({
  id: z.number(),
  nameAr: z.string(),
  nameEn: z.string(),
});

export const CouponListItemSchema = z.object({
  id: z.number(),
  code: z.string(),
  nameAr: z.string(),
  nameEn: z.string(),
  discountType: z.enum(DiscountType),
  discountValue: z.number(),
  /** Percent only: the most EGP the coupon takes off. */
  maxDiscountAmount: z.nullable(z.number()),
  minOrderAmount: z.nullable(z.number()),
  startDate: z.string(),
  endDate: z.nullable(z.string()),
  usageLimit: z.nullable(z.number()),
  perCustomerLimit: z.nullable(z.number()),
  firstBookingOnly: z.boolean(),
  /** Bookings that used it, except rejected / cancelled / expired ones (a no-show still counts). */
  usedCount: z.number(),
  allBranches: z.boolean(),
  bookingTypes: z.array(z.enum(BookingType)),
  status: z.enum(CouponStatus),
  /** UTC ISO string, set while the coupon is stopped. */
  stoppedAt: z.nullable(z.string()),
});

export const CouponDetailsSchema = z.extend(CouponListItemSchema, {
  branches: z.array(CouponBranchRefSchema),
  /** `usageLimit - usedCount`; null = no limit. */
  remainingCount: z.nullable(z.number()),
  /** EGP the counted bookings got off. */
  totalDiscount: z.number(),
  /** UTC. */
  createdAt: z.string(),
  /** UTC; null = never edited. */
  updatedAt: z.nullable(z.string()),
});
