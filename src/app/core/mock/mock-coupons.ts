import { BookingStatus, BookingType } from "@modules/bookings/model/booking.model";
import { CouponStatus, DiscountType } from "@modules/coupons/model/coupon.model";
import { deriveCouponStatus } from "@modules/coupons/utils/coupon-status.util";
import { addDays, cairoToday } from "../../modules/offers/utils/offer-dates.util";
import type { MockBooking, MockCoupon } from "./mock-db";

/**
 * The mock's coupons. Only the rules are stored on {@link MockCoupon}; what depends on time and on
 * bookings is worked out on every read, like the real backend does:
 *
 * - `status`: Stopped → Ended → LimitReached → Scheduled → Active (`deriveCouponStatus`);
 * - `usedCount`: the bookings that used the coupon, except rejected / cancelled / expired ones (a
 *   no-show still counts), plus the coupon's opening count (earlier months, not held here);
 * - `totalDiscount`: what those same bookings got off, plus the opening discount.
 */

const DAY_MS = 86_400_000;

/** The EGP a coupon takes off a booking of `subtotal`: a percent (capped), or a fixed amount. */
export function couponDiscountFor(
  coupon: Pick<MockCoupon, "discountType" | "discountValue" | "maxDiscountAmount">,
  subtotal: number,
): number {
  const raw =
    coupon.discountType === DiscountType.Percent
      ? (subtotal * coupon.discountValue) / 100
      : coupon.discountValue;
  const capped =
    coupon.discountType === DiscountType.Percent && coupon.maxDiscountAmount !== null
      ? Math.min(raw, coupon.maxDiscountAmount)
      : raw;
  // never more than the booking itself
  return Math.round(Math.min(capped, subtotal) * 100) / 100;
}

/** Bookings that used a coupon but don't count for it (the customer got nothing in the end). */
const NOT_COUNTED: readonly BookingStatus[] = [
  BookingStatus.Rejected,
  BookingStatus.Cancelled,
  BookingStatus.Expired,
];

/** `usedCount` and `totalDiscount` of a coupon, from the bookings that used it. */
export function couponUsage(
  coupon: MockCoupon,
  bookings: readonly MockBooking[],
): { usedCount: number; totalDiscount: number } {
  const counted = bookings.filter(
    (b) => b.couponId === coupon.id && !NOT_COUNTED.includes(b.status),
  );
  return {
    usedCount: coupon.openingUsedCount + counted.length,
    totalDiscount:
      Math.round(
        (coupon.openingDiscount + counted.reduce((t, b) => t + b.couponDiscount, 0)) * 100,
      ) / 100,
  };
}

/** The status of a coupon today (Cairo). */
export function couponStatusOf(
  coupon: MockCoupon,
  bookings: readonly MockBooking[],
  today: string = cairoToday(),
): CouponStatus {
  return deriveCouponStatus(
    {
      startDate: coupon.startDate,
      endDate: coupon.endDate,
      usageLimit: coupon.usageLimit,
      usedCount: couponUsage(coupon, bookings).usedCount,
      stoppedAt: coupon.stoppedAt,
    },
    today,
  );
}

/** Seed ids, so the booking seed can point at a coupon. */
export const SEED_COUPON_SUMMER20 = 1;

/**
 * Six coupons, one per kind of status, with dates relative to today (Cairo):
 * SUMMER20 (Active, percent with a cap), WELCOME50 (Active, first booking only, no end),
 * NEWYEAR (Scheduled), RAMADAN10 (Ended), FLASH100 (LimitReached) and VIPONLY (Stopped).
 */
export function buildCouponSeed(now: Date = new Date()): MockCoupon[] {
  const today = cairoToday(now);
  const created = (daysAgo: number): string =>
    new Date(now.getTime() - daysAgo * DAY_MS).toISOString();
  const all = [BookingType.Regular, BookingType.Vip, BookingType.Home];

  const base = {
    maxDiscountAmount: null,
    minOrderAmount: null,
    endDate: null,
    usageLimit: null,
    perCustomerLimit: 1,
    firstBookingOnly: false,
    allBranches: true,
    branchIds: [] as number[],
    bookingTypes: all,
    stoppedAt: null,
    updatedAt: null,
    openingUsedCount: 0,
    openingDiscount: 0,
  };

  return [
    {
      ...base,
      id: SEED_COUPON_SUMMER20,
      code: "SUMMER20",
      nameAr: "خصم الصيف",
      nameEn: "Summer discount",
      discountType: DiscountType.Percent,
      discountValue: 20,
      maxDiscountAmount: 50,
      minOrderAmount: 150,
      startDate: addDays(today, -10),
      endDate: addDays(today, 20),
      usageLimit: 200,
      allBranches: false,
      branchIds: [1],
      bookingTypes: [BookingType.Regular, BookingType.Vip],
      createdAt: created(12),
      openingUsedCount: 35,
      openingDiscount: 1500.5,
    },
    {
      ...base,
      id: 2,
      code: "WELCOME50",
      nameAr: "خصم الترحيب",
      nameEn: "Welcome offer",
      discountType: DiscountType.FixedAmount,
      discountValue: 50,
      minOrderAmount: 200,
      startDate: addDays(today, -30),
      firstBookingOnly: true,
      createdAt: created(32),
      openingUsedCount: 12,
      openingDiscount: 600,
    },
    {
      ...base,
      id: 3,
      code: "NEWYEAR",
      nameAr: "رأس السنة",
      nameEn: "New Year",
      discountType: DiscountType.Percent,
      discountValue: 15,
      startDate: addDays(today, 14),
      endDate: addDays(today, 45),
      usageLimit: 500,
      perCustomerLimit: 2,
      createdAt: created(3),
    },
    {
      ...base,
      id: 4,
      code: "RAMADAN10",
      nameAr: "رمضان",
      nameEn: "Ramadan",
      discountType: DiscountType.Percent,
      discountValue: 10,
      startDate: addDays(today, -60),
      endDate: addDays(today, -10),
      perCustomerLimit: null,
      createdAt: created(65),
      openingUsedCount: 80,
      openingDiscount: 640,
    },
    {
      ...base,
      id: 5,
      code: "FLASH100",
      nameAr: "عرض سريع",
      nameEn: "Flash sale",
      discountType: DiscountType.FixedAmount,
      discountValue: 100,
      minOrderAmount: 300,
      startDate: addDays(today, -5),
      endDate: addDays(today, 30),
      usageLimit: 25,
      createdAt: created(6),
      openingUsedCount: 25,
      openingDiscount: 2500,
    },
    {
      ...base,
      id: 6,
      code: "VIPONLY",
      nameAr: "كبار العملاء",
      nameEn: "VIP only",
      discountType: DiscountType.Percent,
      discountValue: 25,
      maxDiscountAmount: 80,
      startDate: addDays(today, -20),
      endDate: addDays(today, 40),
      allBranches: false,
      branchIds: [1, 2],
      bookingTypes: [BookingType.Vip],
      stoppedAt: created(2),
      createdAt: created(22),
      openingUsedCount: 3,
      openingDiscount: 210,
    },
  ];
}
