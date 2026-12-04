import { PaginationMeta } from "@shared/model/api_response.model";
import { cairoToday } from "../../offers/utils/offer-dates.util";
import { CouponStatus, CouponsSummary } from "../model/coupon.model";

/** What decides a coupon's status. */
export interface CouponStatusInput {
  startDate: string;
  endDate: string | null;
  usageLimit: number | null;
  usedCount: number;
  stoppedAt: string | null;
}

/**
 * Status as the backend calculates it, from the dates (Cairo time), the usage limit and the stop
 * button: Stopped (explicit action, always wins) → Ended (end date passed) → LimitReached (used
 * up) → Scheduled (starts later) → Active. Only the mock backend needs this — the real API sends
 * `status`.
 */
export function deriveCouponStatus(
  coupon: CouponStatusInput,
  today: string = cairoToday(),
): CouponStatus {
  if (coupon.stoppedAt !== null) return CouponStatus.Stopped;
  if (coupon.endDate !== null && coupon.endDate < today) return CouponStatus.Ended;
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
    return CouponStatus.LimitReached;
  if (coupon.startDate > today) return CouponStatus.Scheduled;
  return CouponStatus.Active;
}

/** The list tabs. "Ended" groups Ended and LimitReached (the contract's tabs). */
export type CouponTab = "all" | "active" | "scheduled" | "ended" | "stopped";

export const COUPON_TABS: readonly CouponTab[] = ["all", "active", "scheduled", "ended", "stopped"];

/** The `statuses` query for a tab; `undefined` (no filter) for "All". */
export function statusesForTab(tab: CouponTab): CouponStatus[] | undefined {
  switch (tab) {
    case "active":
      return [CouponStatus.Active];
    case "scheduled":
      return [CouponStatus.Scheduled];
    case "ended":
      return [CouponStatus.Ended, CouponStatus.LimitReached];
    case "stopped":
      return [CouponStatus.Stopped];
    default:
      return undefined;
  }
}

export const EMPTY_COUPONS_SUMMARY: CouponsSummary = {
  all: 0,
  active: 0,
  scheduled: 0,
  ended: 0,
  stopped: 0,
};

/**
 * Reads the tab counts from `GET /coupons` → `meta.additionalData`. Anything missing or not a
 * finite number becomes 0.
 */
export function readCouponsSummary(meta: PaginationMeta | null | undefined): CouponsSummary {
  const data = meta?.additionalData;
  if (!data) return { ...EMPTY_COUPONS_SUMMARY };

  const count = (key: keyof CouponsSummary): number => {
    const value = data[key];
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
  };

  return {
    all: count("all"),
    active: count("active"),
    scheduled: count("scheduled"),
    ended: count("ended"),
    stopped: count("stopped"),
  };
}
