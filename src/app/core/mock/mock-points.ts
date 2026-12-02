import { BookingStatus } from "@modules/bookings/model/booking.model";
import { CustomerPointsEntry, PointsEntryType } from "@modules/customers/model/customer.model";
import { PointsExpiry, SettingsData } from "@modules/settings/model/settings.model";
import { bookingTotal } from "./mock-bookings";
import type { MockBooking, MockCustomer } from "./mock-db";

/**
 * The mock's points ledger. Nothing is stored: the history of a customer is worked out from their
 * bookings, so it follows every status change (approve, reject, cancel, complete…) the way the real
 * backend's does:
 *
 * - using points on a booking → Redeemed (−) when the booking is made;
 * - Rejected / Expired / Cancelled booking → the points come back: Returned (+);
 * - Completed booking → Earned (+) on the amount transferred (Settings → Points);
 * - NoShow keeps the points used.
 *
 * Points that reached their expiry date (Settings → Points → expiry) are not modelled: the mock
 * only stamps `expiresAt` on the points that add to the balance.
 */

const MONTH_DAYS = 30;
const DAY_MS = 86_400_000;

function expiryOf(createdAt: string, settings: SettingsData): string | null {
  const months =
    settings.pointsExpiry === PointsExpiry.After6Months
      ? 6
      : settings.pointsExpiry === PointsExpiry.After12Months
        ? 12
        : 0;
  return months
    ? new Date(Date.parse(createdAt) + months * MONTH_DAYS * DAY_MS).toISOString()
    : null;
}

/** The UTC instant of a salon-local `startAt` (close enough for a mock). */
function asUtc(startAt: string): string {
  return new Date(`${startAt}Z`).toISOString();
}

/** Every row of the customer's history, newest first. */
export function pointsHistoryOf(
  customer: MockCustomer,
  bookings: readonly MockBooking[],
  settings: SettingsData,
): CustomerPointsEntry[] {
  const rows: CustomerPointsEntry[] = [];
  const push = (
    id: number,
    type: PointsEntryType,
    points: number,
    createdAt: string,
    booking: MockBooking | null,
  ): void => {
    rows.push({
      id,
      type,
      points,
      bookingId: booking?.id ?? null,
      bookingNumber: booking?.bookingNumber ?? null,
      expiresAt: points > 0 ? expiryOf(createdAt, settings) : null,
      createdAt,
    });
  };

  if (customer.openingPoints > 0) {
    push(customer.id, PointsEntryType.Earned, customer.openingPoints, customer.createdAt, null);
  }

  for (const b of bookings.filter((x) => x.customerId === customer.id)) {
    if (b.pointsUsed > 0)
      push(b.id * 10 + 1, PointsEntryType.Redeemed, -b.pointsUsed, b.submittedAt, b);

    const givenBack =
      b.status === BookingStatus.Rejected ||
      b.status === BookingStatus.Expired ||
      b.status === BookingStatus.Cancelled;
    if (givenBack && b.pointsUsed > 0) {
      const at = b.rejectedAt ?? b.cancellation?.cancelledAt ?? asUtc(b.startAt);
      push(b.id * 10 + 2, PointsEntryType.Returned, b.pointsUsed, at, b);
    }

    if (b.status === BookingStatus.Completed && settings.pointsEnabled) {
      const earned = Math.floor(bookingTotal(b) / Math.max(1, settings.pointsEarnAmount));
      if (earned > 0) push(b.id * 10, PointsEntryType.Earned, earned, asUtc(b.startAt), b);
    }
  }

  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}

/** The balance: what the history adds up to (never below zero). */
export function pointsBalanceOf(history: readonly CustomerPointsEntry[]): number {
  return Math.max(
    0,
    history.reduce((sum, row) => sum + row.points, 0),
  );
}
