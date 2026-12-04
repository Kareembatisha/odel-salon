import { TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it } from "vitest";

import { BookingStatus, PaymentMethod } from "@modules/bookings/model/booking.model";
import { PointsEntryType } from "@modules/customers/model/customer.model";
import { bookingSubtotal, bookingTotal } from "./mock-bookings";
import { MockDb } from "./mock-db";
import { pointsBalanceOf, pointsHistoryOf } from "./mock-points";

describe("mock points ledger", () => {
  let db: MockDb;
  const booking = (id: number) => db.bookings.find((b) => b.id === id)!;
  const historyOf = (customerId: number) =>
    pointsHistoryOf(
      db.customers.find((c) => c.id === customerId)!,
      db.bookings,
      db.settings,
    );

  beforeEach(() => {
    db = TestBed.inject(MockDb);
  });

  describe("the seed", () => {
    it("pays 411 partly with a coupon and points: the transfer is what is left of both", () => {
      const b = booking(411);

      expect(b.couponCode).toBe("SUMMER20");
      expect(b.couponDiscount).toBeGreaterThan(0);
      expect(b.pointsUsed).toBe(400);
      expect(b.pointsDiscount).toBe(40);
      expect(bookingTotal(b)).toBe(
        Math.round((bookingSubtotal(b) - b.couponDiscount - 40) * 100) / 100,
      );
      expect(b.paymentMethod).not.toBe(PaymentMethod.Points);
    });

    it("pays 410 and 412 fully with points: nothing transferred", () => {
      for (const id of [410, 412]) {
        const b = booking(id);
        expect(b.paymentMethod).toBe(PaymentMethod.Points);
        expect(bookingTotal(b)).toBe(0);
        expect(b.pointsDiscount).toBe(bookingSubtotal(b));
        expect(b.refund).toBeNull();
      }
    });

    it("never leaves a customer with a negative balance", () => {
      for (const c of db.customers) {
        const sum = historyOf(c.id).reduce((total, row) => total + row.points, 0);
        expect(sum, c.fullName).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe("history", () => {
    it("gives the customer's opening points, a Redeemed row per use, and Returned for a cancelled one", () => {
      const customerId = booking(412).customerId; // 412: paid with points, then cancelled
      const rows = historyOf(customerId);
      const of412 = rows.filter((r) => r.bookingId === 412);

      expect(of412.map((r) => r.type).sort()).toEqual([
        PointsEntryType.Redeemed,
        PointsEntryType.Returned,
      ]);
      expect(of412.reduce((t, r) => t + r.points, 0)).toBe(0); // the points came back
      expect(rows.some((r) => r.type === PointsEntryType.Earned && r.bookingId === null)).toBe(
        true,
      );
    });

    it("is newest first, signed, and stamps an expiry only on rows that add points", () => {
      const rows = historyOf(booking(410).customerId);
      const dates = rows.map((r) => r.createdAt);

      expect(dates).toEqual([...dates].sort().reverse());
      for (const r of rows) {
        if (r.points < 0) expect(r.expiresAt).toBeNull();
      }
    });

    it("keeps the points of a missed booking and earns on a completed one", () => {
      const b = booking(411);
      const customerId = b.customerId;
      const used = historyOf(customerId).reduce((t, r) => t + r.points, 0);

      b.status = BookingStatus.NoShow;
      expect(historyOf(customerId).reduce((t, r) => t + r.points, 0)).toBe(used); // kept

      b.status = BookingStatus.Completed;
      const earned = historyOf(customerId).find(
        (r) => r.type === PointsEntryType.Earned && r.bookingId === 411,
      );
      expect(earned!.points).toBeGreaterThan(0);
    });

    it("balance is what the history adds up to", () => {
      const rows = historyOf(booking(411).customerId);

      expect(pointsBalanceOf(rows)).toBe(
        Math.max(
          0,
          rows.reduce((t, r) => t + r.points, 0),
        ),
      );
    });
  });
});
