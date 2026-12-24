import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChairType } from "@modules/chairs/model/chair.model";
import {
  BookingStatus,
  BookingType,
  CardPaymentStatus,
  PaymentMethod,
  RefundStatus,
} from "@modules/bookings/model/booking.model";
import { cairoToday } from "@shared/utils/salon-date.util";
import {
  bookingDuration,
  bookingEndAt,
  bookingNumberOf,
  bookingSubtotal,
  bookingTotal,
  buildMockBookingSeed,
  cairoDayOf,
  canCompleteBooking,
  customerStats,
  isBookingInProgress,
  isManualRefundOnly,
  isUpcomingBooking,
  settleBookings,
  upcomingBookingsCount,
  upcomingBookingsFor,
  noShowRefund,
} from "./mock-bookings";
import { MockBooking, MockDb } from "./mock-db";

// 12:00 in Cairo (UTC+2 in November). Every relative seed offset stays inside this one day.
const NOW = new Date("2026-11-13T10:00:00Z");
const TODAY = "2026-11-13";

describe("mock bookings", () => {
  let db: MockDb;

  /** A Confirmed 30-minute booking of barber 1 that starts at the given Cairo wall clock. */
  const booking = (startAt: string, over: Partial<MockBooking> = {}): MockBooking => ({
    ...upcomingBookingsFor(1, 1)[0],
    startAt,
    ...over,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    db = TestBed.inject(MockDb);
  });

  afterEach(() => vi.useRealTimers());

  describe("seed", () => {
    const inBranch = (id: number) => db.bookings.filter((b) => b.branchId === id);

    it("has 11 bookings, all in the first branch (the one the pages open on); the others have none", () => {
      expect(db.bookings).toHaveLength(11);
      expect([1, 2, 3, 4, 5].map((id) => inBranch(id).length)).toEqual([11, 0, 0, 0, 0]);
    });

    it("has every status a booking can have: there is no review step, a paid booking is Confirmed", () => {
      const byStatus = (status: BookingStatus) => db.bookings.filter((b) => b.status === status);

      expect(byStatus(BookingStatus.Confirmed).length).toBeGreaterThan(0);
      expect(byStatus(BookingStatus.Completed)).toHaveLength(1);
      expect(byStatus(BookingStatus.NoShow)).toHaveLength(1);
      const cancelled = byStatus(BookingStatus.Cancelled);
      expect(cancelled.map((b) => b.cancellation!.cancelledByBranch).sort()).toEqual([
        false,
        false,
        true,
        true,
      ]);
      expect(db.bookings.filter((b) => isBookingInProgress(b, NOW))).toHaveLength(1);
    });

    it("numbers them 401 to 411", () => {
      expect(db.bookings.map((b) => [b.id, b.status])).toEqual([
        [401, BookingStatus.Confirmed],
        [402, BookingStatus.Confirmed],
        [403, BookingStatus.Confirmed],
        [404, BookingStatus.Completed],
        [405, BookingStatus.NoShow],
        [406, BookingStatus.Cancelled],
        [407, BookingStatus.Cancelled],
        [408, BookingStatus.Confirmed],
        [409, BookingStatus.Confirmed],
        [410, BookingStatus.Cancelled],
        [411, BookingStatus.Cancelled],
      ]);
    });

    it("gives every booking its own id and a matching `OD-000xxx` number", () => {
      expect(new Set(db.bookings.map((b) => b.id)).size).toBe(db.bookings.length);
      for (const b of db.bookings) expect(b.bookingNumber).toBe(bookingNumberOf(b.id));
      expect(bookingNumberOf(482)).toBe("OD-000482");
    });

    it("only books what the branch offers, with an active barber of that branch", () => {
      for (const b of db.bookings) {
        const branch = db.branches.find((x) => x.id === b.branchId)!;
        const allowed =
          b.type === BookingType.Vip
            ? branch.allowsVip
            : b.type === BookingType.Home
              ? branch.allowsHome
              : branch.allowsRegular;
        expect(allowed, `booking ${b.id} type ${b.type} in ${branch.nameEn}`).toBe(true);

        const barber = db.barbers.find((x) => x.id === b.barberId)!;
        expect(barber.branchId).toBe(b.branchId);
        expect(barber.isActive).toBe(true);
      }
    });

    it("seats Home bookings at an address (no chair) and the others on a chair of their type", () => {
      for (const b of db.bookings) {
        if (b.type === BookingType.Home) {
          expect(b.chairId).toBeNull();
          expect(b.homeAddress).toBeTruthy();
        } else {
          const chair = db.chairs.find((c) => c.id === b.chairId)!;
          expect(chair.branchId).toBe(b.branchId);
          expect(chair.type).toBe(b.type === BookingType.Vip ? ChairType.Vip : ChairType.Regular);
          expect(b.homeAddress).toBeNull();
        }
      }
    });

    it("books existing customers and priced services", () => {
      for (const b of db.bookings) {
        expect(db.customers.some((c) => c.id === b.customerId)).toBe(true);
        expect(b.items.length).toBeGreaterThan(0);
        expect(bookingSubtotal(b)).toBeGreaterThan(0);
      }
    });

    it("pays online with a card or a wallet, each with its Paymob payment; points-only bookings have none", () => {
      for (const b of db.bookings) {
        const online =
          b.paymentMethod === PaymentMethod.Card || b.paymentMethod === PaymentMethod.Wallet;
        expect(b.cardPayment !== null, `booking ${b.id}`).toBe(online);
      }
      const wallet = db.bookings.find((b) => b.paymentMethod === PaymentMethod.Wallet)!;
      expect(wallet.cardPayment!.cardBrand).toBe("VodafoneCash");
    });

    it("has two refunds the card / wallet could not send (a card one and a manual-only wallet one)", () => {
      const failed = db.bookings.filter(
        (b) => b.cardPayment?.status === CardPaymentStatus.RefundFailed,
      );

      expect(failed.map((b) => [b.id, b.paymentMethod, isManualRefundOnly(b)])).toEqual([
        [407, PaymentMethod.Wallet, true],
        [411, PaymentMethod.Card, false],
      ]);
      for (const b of failed) expect(b.cardPayment!.failureMessage).toBeTruthy();
    });

    it("has exactly one booking in progress in the first branch", () => {
      expect(inBranch(1).filter((b) => isBookingInProgress(b, NOW))).toHaveLength(1);
    });

    it("owes refunds only for Cancelled and Missed bookings — and charges the missed fee", () => {
      for (const b of db.bookings) {
        const owes = [BookingStatus.Cancelled, BookingStatus.NoShow].includes(b.status);
        // a booking paid fully with points has nothing to give back (its points return instead)
        expect(b.refund !== null, `booking ${b.id}`).toBe(owes && bookingTotal(b) > 0);
        if (!b.refund) continue;

        if (b.status === BookingStatus.NoShow) {
          expect(b.refund.feeAmount).toBeCloseTo(bookingTotal(b) * 0.2, 2);
          expect(b.refund.amount + b.refund.feeAmount!).toBeCloseTo(bookingTotal(b), 2);
        } else {
          expect(b.refund.feeAmount).toBeNull();
          expect(b.refund.amount).toBe(bookingTotal(b));
        }
      }
    });

    it("has refunds still owed and refunds already sent", () => {
      const statuses = new Set(db.bookings.map((b) => b.refund?.status));
      expect(statuses.has(RefundStatus.Waiting)).toBe(true);
      expect(statuses.has(RefundStatus.Sent)).toBe(true);
    });

    it("covers every status, both chair types (no Home: the first branch doesn't take it) and every payment method", () => {
      expect(new Set(db.bookings.map((b) => b.status)).size).toBe(4);
      expect(new Set(db.bookings.map((b) => b.type))).toEqual(
        new Set([BookingType.Regular, BookingType.Vip]),
      );
      expect(new Set(db.bookings.map((b) => b.paymentMethod))).toEqual(
        new Set([PaymentMethod.Card, PaymentMethod.Wallet, PaymentMethod.Points]),
      );
    });

    it("gives the first branch one barber without upcoming bookings (attendance can toggle freely)", () => {
      const counts = db.barbers
        .filter((b) => b.branchId === 1 && b.isActive)
        .map((b) => db.upcomingBookingsCount(b.id, NOW));

      expect(counts).toEqual([3, 0, 2]);
    });

    it("can be built again from the same data with the same result", () => {
      const again = buildMockBookingSeed(db, NOW);
      expect(again.bookings).toEqual(db.bookings);
      expect(again.customers).toEqual(db.customers);
    });

    it("skips rows of a branch that doesn't exist or has no active barber, instead of half-building", () => {
      const seed = buildMockBookingSeed(
        { branches: [], barbers: db.barbers, chairs: db.chairs, services: db.services },
        NOW,
      );
      expect(seed.bookings).toEqual([]);
    });
  });

  describe("derived values", () => {
    it("adds up the total, the duration and the end time", () => {
      const b = booking("2026-11-13T19:00:00", {
        items: [
          { serviceId: 1, nameAr: "", nameEn: "Haircut", durationMinutes: 30, price: 200 },
          { serviceId: 2, nameAr: "", nameEn: "Beard trim", durationMinutes: 20, price: 140 },
        ],
      });

      expect(bookingTotal(b)).toBe(340);
      expect(bookingDuration(b)).toBe(50);
      expect(bookingEndAt(b)).toBe("2026-11-13T19:50:00");
    });

    it("is 'Started' only for a Confirmed booking between its start and its end", () => {
      expect(isBookingInProgress(booking("2026-11-13T11:45:00"), NOW)).toBe(true);
      expect(isBookingInProgress(booking("2026-11-13T12:00:00"), NOW)).toBe(true); // starts now
      expect(isBookingInProgress(booking("2026-11-13T11:30:00"), NOW)).toBe(false); // ends now
      expect(isBookingInProgress(booking("2026-11-13T12:01:00"), NOW)).toBe(false); // not yet
      expect(
        isBookingInProgress(
          booking("2026-11-13T11:45:00", { status: BookingStatus.Cancelled }),
          NOW,
        ),
      ).toBe(false);
    });

    it("lets a booking be ended only once Confirmed and started", () => {
      expect(canCompleteBooking(booking("2026-11-13T12:00:00"), NOW)).toBe(true);
      expect(canCompleteBooking(booking("2026-11-13T12:01:00"), NOW)).toBe(false);
      expect(
        canCompleteBooking(
          booking("2026-11-13T11:00:00", { status: BookingStatus.Completed }),
          NOW,
        ),
      ).toBe(false);
    });

    it("counts a booking as upcoming while it is confirmed and hasn't ended", () => {
      expect(isUpcomingBooking(booking("2026-11-13T11:31:00"), NOW)).toBe(true); // ends 12:01
      expect(isUpcomingBooking(booking("2026-11-13T11:30:00"), NOW)).toBe(false); // ends 12:00
      expect(
        isUpcomingBooking(booking("2026-11-13T15:00:00", { status: BookingStatus.Cancelled }), NOW),
      ).toBe(false);
      expect(
        isUpcomingBooking(booking("2026-11-13T15:00:00", { status: BookingStatus.Completed }), NOW),
      ).toBe(false);
    });

    it("counts a barber's upcoming bookings only", () => {
      const list = [
        booking("2026-11-13T15:00:00"),
        booking("2026-11-13T16:00:00"),
        booking("2026-11-13T17:00:00", { status: BookingStatus.Cancelled }),
        booking("2026-11-13T18:00:00", { barberId: 2 }),
      ];

      expect(upcomingBookingsCount(list, 1, NOW)).toBe(2);
      expect(upcomingBookingsCount(list, 2, NOW)).toBe(1);
      expect(upcomingBookingsCount(list, 3, NOW)).toBe(0);
    });

    it("tells a customer's completed visits from missed ones, across branches", () => {
      const list = [
        booking("2026-11-01T10:00:00", { status: BookingStatus.Completed, customerId: 7 }),
        booking("2026-11-02T10:00:00", {
          status: BookingStatus.Completed,
          customerId: 7,
          branchId: 3,
        }),
        booking("2026-11-03T10:00:00", { status: BookingStatus.NoShow, customerId: 7 }),
        booking("2026-11-04T10:00:00", { status: BookingStatus.Completed, customerId: 8 }),
      ];

      expect(customerStats(list, 7)).toEqual({ visitsCount: 2, noShowCount: 1 });
      expect(customerStats(list, 9)).toEqual({ visitsCount: 0, noShowCount: 0 });
    });

    it("answers the Cairo day of an instant, not the UTC day", () => {
      expect(cairoDayOf("2026-11-12T22:30:00Z")).toBe("2026-11-13");
      expect(cairoToday(NOW)).toBe(TODAY);
    });
  });

  describe("settleBookings", () => {
    it("completes a Confirmed booking 2 hours after it ends — not before", () => {
      const done = booking("2026-11-13T09:29:00"); // ends 09:59 → +2h = 11:59
      const open = booking("2026-11-13T09:31:00"); // ends 10:01 → +2h = 12:01

      settleBookings([done, open], NOW);

      expect(done.status).toBe(BookingStatus.Completed);
      expect(open.status).toBe(BookingStatus.Confirmed);
    });

    it("never expires or cancels a booking by itself: nothing waits for a review any more", () => {
      const open = booking("2026-11-13T07:00:00");

      settleBookings([open], new Date(NOW.getTime() - 5 * 60 * 60_000));

      expect(open.status).toBe(BookingStatus.Confirmed);
    });

    it("leaves every other status alone and is safe to repeat", () => {
      const list = [
        booking("2026-11-13T08:00:00", { status: BookingStatus.Cancelled }),
        booking("2026-11-13T08:00:00", { status: BookingStatus.NoShow }),
        booking("2026-11-13T08:00:00", { status: BookingStatus.Completed }),
      ];

      settleBookings(list, NOW);
      const once = JSON.stringify(list);
      settleBookings(list, NOW);

      expect(JSON.stringify(list)).toBe(once);
      expect(list.map((b) => b.status)).toEqual([
        BookingStatus.Cancelled,
        BookingStatus.NoShow,
        BookingStatus.Completed,
      ]);
    });

    it("keeps time moving in the seeded data: hours later the open bookings have completed", () => {
      vi.setSystemTime(new Date(NOW.getTime() + 8 * 60 * 60_000));
      db.settleBookings();

      expect(db.bookings.find((b) => b.id === 401)!.status).toBe(BookingStatus.Completed);
    });
  });

  describe("upcomingBookingsFor (test helper)", () => {
    it("builds that many Confirmed bookings for the barber, one hour apart, in the future", () => {
      const list = upcomingBookingsFor(5, 3);

      expect(list).toHaveLength(3);
      expect(list.every((b) => b.barberId === 5 && b.status === BookingStatus.Confirmed)).toBe(
        true,
      );
      expect(new Set(list.map((b) => b.id)).size).toBe(3);
      expect(upcomingBookingsCount(list, 5, new Date())).toBe(3);
    });
  });
});

describe("noShowRefund", () => {
  it("takes the fee percent it is given, not a fixed one", () => {
    expect(noShowRefund(340, 20)).toEqual({ amount: 272, feeAmount: 68 });
    expect(noShowRefund(340, 50)).toEqual({ amount: 170, feeAmount: 170 });
    expect(noShowRefund(340, 0)).toEqual({ amount: 340, feeAmount: 0 });
    expect(noShowRefund(340, 100)).toEqual({ amount: 0, feeAmount: 340 });
  });

  it("rounds to piasters", () => {
    expect(noShowRefund(99.99, 33)).toEqual({ amount: 66.99, feeAmount: 33 });
  });
});
