import { PaginationMeta } from "@shared/model/api_response.model";
import { BookingCounters } from "../model/booking.model";

/** A missing, non-numeric or non-finite counter counts as 0 (never `NaN` / `undefined` on a badge). */
function count(data: Record<string, unknown> | null | undefined, key: string): number {
  const value = data?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** `meta.additionalData` of GET /bookings → the "Today" badge. */
export function readBookingCounters(meta: PaginationMeta | null | undefined): BookingCounters {
  const data = meta?.additionalData;
  return {
    todayCount: count(data, "todayCount"),
  };
}
