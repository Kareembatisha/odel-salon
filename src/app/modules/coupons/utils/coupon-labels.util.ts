import { StatusBadgeVariant } from "@shared/components/status-badge/status-badge.component";
import { BookingType } from "@modules/bookings/model/booking.model";
import { formatPrice } from "../../services/utils/service-price.util";
import { formatOfferDate } from "../../offers/utils/offer-dates.util";
import { CouponListItem, CouponStatus, DiscountType } from "../model/coupon.model";

/** i18n key of a status label (`COUPONS.STATUS.*`). */
const STATUS_KEYS: Record<CouponStatus, string> = {
  [CouponStatus.Active]: "COUPONS.STATUS.ACTIVE",
  [CouponStatus.Scheduled]: "COUPONS.STATUS.SCHEDULED",
  [CouponStatus.Ended]: "COUPONS.STATUS.ENDED",
  [CouponStatus.LimitReached]: "COUPONS.STATUS.LIMIT_REACHED",
  [CouponStatus.Stopped]: "COUPONS.STATUS.STOPPED",
};

const STATUS_VARIANTS: Record<CouponStatus, StatusBadgeVariant> = {
  [CouponStatus.Active]: "success",
  [CouponStatus.Scheduled]: "info",
  [CouponStatus.Ended]: "neutral",
  [CouponStatus.LimitReached]: "warning",
  [CouponStatus.Stopped]: "danger",
};

/** Translation key for a status badge. An unknown status (newer backend) falls back to Ended's. */
export function couponStatusKey(status: CouponStatus): string {
  return STATUS_KEYS[status] ?? STATUS_KEYS[CouponStatus.Ended];
}

/** Badge colour for a status. Text is always shown too, so colour is never the only signal. */
export function couponStatusVariant(status: CouponStatus): StatusBadgeVariant {
  return STATUS_VARIANTS[status] ?? "neutral";
}

export function isCouponStopped(coupon: Pick<CouponListItem, "status">): boolean {
  return coupon.status === CouponStatus.Stopped;
}

/**
 * Whether the row shows Stop / Resume: Stop on Active and Scheduled coupons, Resume on Stopped
 * ones. An Ended or used-up coupon has nothing left to stop (and resuming it would change nothing).
 */
export function canToggleCoupon(coupon: Pick<CouponListItem, "status">): boolean {
  return (
    coupon.status === CouponStatus.Active ||
    coupon.status === CouponStatus.Scheduled ||
    coupon.status === CouponStatus.Stopped
  );
}

/** A coupon used by any booking is kept for the history — the backend answers 409 to a delete. */
export function canDeleteCoupon(coupon: Pick<CouponListItem, "usedCount">): boolean {
  return coupon.usedCount === 0;
}

const BOOKING_TYPE_KEYS: Record<BookingType, string> = {
  [BookingType.Regular]: "COUPONS.BOOKING_TYPE.REGULAR",
  [BookingType.Vip]: "COUPONS.BOOKING_TYPE.VIP",
  [BookingType.Home]: "COUPONS.BOOKING_TYPE.HOME",
};

export function couponBookingTypeKey(type: BookingType): string {
  return BOOKING_TYPE_KEYS[type] ?? BOOKING_TYPE_KEYS[BookingType.Regular];
}

/** Every booking type, in the contract's order. */
export const COUPON_BOOKING_TYPES: readonly BookingType[] = [
  BookingType.Regular,
  BookingType.Vip,
  BookingType.Home,
];

type Translate = (key: string, params?: object) => string;

/** A plain number: no trailing ".00" ("20", "12.5"). */
function plain(value: number, lang: string): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}

/** "20%" or "EGP 30" — what the coupon takes off. */
export function discountText(
  coupon: Pick<CouponListItem, "discountType" | "discountValue">,
  lang: string,
  currency: string,
): string {
  return coupon.discountType === DiscountType.Percent
    ? `${plain(coupon.discountValue, lang)}%`
    : formatPrice(coupon.discountValue, lang, currency);
}

/** "Up to EGP 50" for a capped percent coupon, null otherwise. */
export function discountCapText(
  coupon: Pick<CouponListItem, "discountType" | "maxDiscountAmount">,
  lang: string,
  currency: string,
  t: Translate,
): string | null {
  if (coupon.discountType !== DiscountType.Percent || coupon.maxDiscountAmount === null)
    return null;
  return t("COUPONS.UP_TO", { amount: formatPrice(coupon.maxDiscountAmount, lang, currency) });
}

/** "37 / 200", or "37 · No limit". */
export function couponUsageText(
  coupon: Pick<CouponListItem, "usedCount" | "usageLimit">,
  lang: string,
  noLimitLabel: string,
): string {
  const used = plain(coupon.usedCount, lang);
  return coupon.usageLimit === null
    ? `${used} · ${noLimitLabel}`
    : `${used} / ${plain(coupon.usageLimit, lang)}`;
}

/** 0 – 100 for a usage bar; 0 when there is no limit. */
export function couponUsagePercent(
  coupon: Pick<CouponListItem, "usedCount" | "usageLimit">,
): number {
  if (coupon.usageLimit === null || coupon.usageLimit <= 0) return 0;
  return Math.min(100, Math.round((coupon.usedCount / coupon.usageLimit) * 100));
}

/**
 * The one date that matters for a coupon's status, shown under its badge:
 * "Starts Dec 20, 2026" (scheduled), "Ended Nov 30, 2026", "Ends Dec 31, 2026", or "No end".
 */
export function couponDateHint(
  coupon: Pick<CouponListItem, "status" | "startDate" | "endDate">,
  lang: string,
  t: Translate,
): string {
  if (coupon.status === CouponStatus.Scheduled) {
    return t("COUPONS.DATE_HINT.STARTS", { date: formatOfferDate(coupon.startDate, lang) });
  }
  if (!coupon.endDate) return t("COUPONS.NO_END");

  return t(
    coupon.status === CouponStatus.Ended ? "COUPONS.DATE_HINT.ENDED" : "COUPONS.DATE_HINT.ENDS",
    { date: formatOfferDate(coupon.endDate, lang) },
  );
}
