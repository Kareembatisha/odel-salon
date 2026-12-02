import { PointsDiscountLimit } from "../model/settings.model";

/** The booking total the page's live examples use ("EGP 340 booking …"). */
export const EXAMPLE_BOOKING_TOTAL = 340;

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** "EGP 340 booking → EGP 68 fee, EGP 272 refunded" for a no-show fee percent. */
export function noShowExample(
  feePercent: number,
  total = EXAMPLE_BOOKING_TOTAL,
): { total: number; fee: number; refund: number } {
  const fee = round2((total * feePercent) / 100);
  return { total, fee, refund: round2(total - fee) };
}

/**
 * "EGP 340 booking → max EGP 170 off": the most points can take off the example booking, or `null`
 * with no limit (or no usable value yet). A fixed amount can't exceed the booking itself.
 */
export function maxPointsDiscountExample(
  limit: PointsDiscountLimit,
  value: number | null,
  total = EXAMPLE_BOOKING_TOTAL,
): number | null {
  if (limit === PointsDiscountLimit.None || value === null || !(value > 0)) return null;
  const amount = limit === PointsDiscountLimit.Percent ? (total * value) / 100 : value;
  return round2(Math.min(total, amount));
}

/**
 * "Shown times: 7:00, 7:30, 8:00…": the first times customers would see for a slot length, counted
 * from 7:00. Empty while the length isn't a usable number.
 */
export function slotTimesExample(slotMinutes: number, count = 3, startMinutes = 7 * 60): string[] {
  if (!Number.isFinite(slotMinutes) || slotMinutes < 1) return [];
  return Array.from({ length: count }, (_, i) => {
    const total = startMinutes + i * slotMinutes;
    const h = Math.floor(total / 60) % 24;
    const m = Math.floor(total % 60);
    return `${h}:${String(m).padStart(2, "0")}`;
  });
}
