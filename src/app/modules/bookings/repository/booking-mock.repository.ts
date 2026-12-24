import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Observable } from "rxjs";

import { MockBooking, MockDb } from "@core/mock/mock-db";
import {
  bookingDuration,
  bookingEndAt,
  bookingSubtotal,
  bookingTotal,
  canCancelBooking,
  canCompleteBooking,
  canNoShowBooking,
  canStartBooking,
  customerStats,
  isBookingInProgress,
  isManualRefundOnly,
  isUpcomingBooking,
  noShowRefund,
  settleCardRefund,
} from "@core/mock/mock-bookings";
import {
  mockFail,
  mockInvalid,
  mockNotFoundBody,
  mockReply,
  mockReplyWithMeta,
} from "@core/mock/mock-responses";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { cairoToday } from "@shared/utils/salon-date.util";
import {
  BookingDetails,
  BookingListItem,
  BookingStatus,
  BookingTab,
  BookingsQuery,
  CardPaymentStatus,
  PaymentMethod,
  RefundStatus,
} from "../model/booking.model";
import { bookingDay, cairoNow } from "@shared/utils/booking-dates.util";
import {
  defaultWeek,
  openEveryDay,
  toMinutes,
  workingWindows,
} from "@modules/barbers/utils/barber-schedule.util";
import { IBookingRepository } from "./booking.repository";

/** Largest page the API serves. */
const MAX_PAGE_SIZE = 100;

/** Longest reason the API accepts for a cancellation. */
const MAX_REASON_LENGTH = 500;

/** The staff member the mock records as the one who cancelled. */
const MOCK_STAFF_NAME = "Branch staff";

/** Mock barber ratings (null = no reviews yet), picked by barber id so a barber keeps one rating. */
const RATINGS: Array<number | null> = [4.9, 4.7, null, 4.5, 4.8, 4.6];

/**
 * In-memory implementation of {@link IBookingRepository}.
 *
 * Reads from and writes to the shared {@link MockDb} (the same bookings the barbers' schedule
 * uses) and enforces the contract's rules: tabs and filters, ordering, the "Today" counter of the
 * selected branch (or customer), 404 for a missing booking, and for the actions their 400 / 409
 * answers: "End session" and "Missed" only after the start time of a Confirmed booking, "Cancel" and
 * "Reassign barber" only while a Confirmed booking hasn't ended. The time-driven change
 * (auto-completion) is applied before every call.
 */
@Injectable({ providedIn: "root" })
export class BookingMockRepository implements IBookingRepository {
  private readonly db = inject(MockDb);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);

  // ----------------------------------------------------------
  // Read Operations
  // ----------------------------------------------------------

  /** Tab + filters, ordered like the API; `meta.additionalData` has the branch's counters. */
  getBookings(q: BookingsQuery): Observable<ApiResponse<BookingListItem[]>> {
    const now = new Date();
    this.db.settleBookings(now);

    if (q.dateFrom && q.dateTo && q.dateTo < q.dateFrom) {
      return mockInvalid(this.notify, "DateTo", "BOOKINGS.ERRORS.INVALID_DATE_RANGE");
    }

    const today = cairoToday(now);
    const statuses = new Set(q.statuses ?? []);
    const methods = new Set(q.paymentMethods ?? []);
    const term = (q.search ?? "").trim().replace(/^#/, "").toLowerCase();
    const tab = q.tab ?? BookingTab.All;

    const matches = this.db.bookings.filter((b) => {
      const day = bookingDay(b.startAt) ?? "";
      return (
        this.inTab(b, tab, today, now) &&
        (q.branchId === undefined || b.branchId === q.branchId) &&
        (q.barberId === undefined || b.barberId === q.barberId) &&
        (q.customerId === undefined || b.customerId === q.customerId) &&
        (q.couponId === undefined || b.couponId === q.couponId) &&
        (q.type === undefined || b.type === q.type) &&
        (!statuses.size || statuses.has(b.status)) &&
        (!q.dateFrom || day >= q.dateFrom) &&
        (!q.dateTo || day <= q.dateTo) &&
        (!methods.size || methods.has(b.paymentMethod)) &&
        (!term || this.matchesSearch(b, term))
      );
    });

    // Today and Upcoming: soonest first. All and Past: newest first.
    const soonestFirst = tab === BookingTab.Today || tab === BookingTab.Upcoming;
    matches.sort((a, b) =>
      soonestFirst
        ? a.startAt.localeCompare(b.startAt) || a.id - b.id
        : b.startAt.localeCompare(a.startAt) || b.id - a.id,
    );

    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, q.pageSize));
    const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    const pageNumber = Math.max(1, q.pageNumber);
    const start = (pageNumber - 1) * pageSize;

    // Counters belong to the selected branch (and customer) only — the other filters and the search
    // don't move them.
    const ofBranch = this.db.bookings.filter(
      (b) =>
        (q.branchId === undefined || b.branchId === q.branchId) &&
        (q.customerId === undefined || b.customerId === q.customerId) &&
        (q.couponId === undefined || b.couponId === q.couponId),
    );

    return mockReplyWithMeta(
      matches.slice(start, start + pageSize).map((b) => this.toListItem(b, now)),
      {
        currentPage: pageNumber,
        pageSize,
        totalPages,
        totalCount: matches.length,
        hasPreviousPage: pageNumber > 1,
        hasNextPage: pageNumber < totalPages,
        additionalData: {
          todayCount: ofBranch.filter((b) => bookingDay(b.startAt) === today).length,
        },
      },
    );
  }

  /** A `status: false` 404 body when the booking doesn't exist. */
  getBookingById(id: number): Observable<ApiResponse<BookingDetails>> {
    const now = new Date();
    this.db.settleBookings(now);

    const booking = this.db.bookings.find((b) => b.id === id);
    if (!booking) return mockNotFoundBody("Booking not found");

    return mockReply(this.toDetails(booking, now));
  }

  // ----------------------------------------------------------
  // Write Operations
  // ----------------------------------------------------------

  /** Confirmed → Completed, only after the start time. 404 / 409 like the contract. */
  /** "Start session": a Confirmed booking, from 15 minutes before its time until its end. */
  startBooking(id: number): Observable<ApiResponse<null>> {
    const now = new Date();
    this.db.settleBookings(now);

    const booking = this.db.bookings.find((b) => b.id === id);
    if (!booking) return this.fail("BOOKINGS.ERRORS.NOT_FOUND", 404);
    if (booking.status !== BookingStatus.Confirmed || booking.startedAt) {
      return this.fail("BOOKINGS.ERRORS.NOT_ALLOWED", 409);
    }
    if (!canStartBooking(booking, now)) {
      return this.fail(
        bookingEndAt(booking) <= cairoNow(now)
          ? "BOOKINGS.ERRORS.ALREADY_ENDED"
          : "BOOKINGS.ERRORS.NOT_STARTED",
        409,
      );
    }

    booking.startedAt = cairoNow(now);
    return mockReply(null, "Booking Updated Successfully");
  }

  completeBooking(id: number): Observable<ApiResponse<null>> {
    const now = new Date();
    this.db.settleBookings(now);

    const booking = this.db.bookings.find((b) => b.id === id);
    if (!booking) return this.fail("BOOKINGS.ERRORS.NOT_FOUND", 404);
    if (booking.status !== BookingStatus.Confirmed) {
      return this.fail("BOOKINGS.ERRORS.NOT_ALLOWED", 409);
    }
    if (!canCompleteBooking(booking, now)) return this.fail("BOOKINGS.ERRORS.NOT_STARTED", 409);

    booking.status = BookingStatus.Completed;
    return mockReply(null, "Booking Updated Successfully");
  }

  /** Confirmed → Cancelled by the branch; the paid money is refunded automatically. */
  cancelBooking(id: number, reason: string): Observable<ApiResponse<null>> {
    const now = new Date();
    this.db.settleBookings(now);

    const text = reason.trim();
    if (!text || text.length > MAX_REASON_LENGTH) {
      return mockInvalid(this.notify, "Reason", "BOOKINGS.ERRORS.INVALID_REASON");
    }

    const booking = this.db.bookings.find((b) => b.id === id);
    if (!booking) return this.fail("BOOKINGS.ERRORS.NOT_FOUND", 404);
    if (booking.status !== BookingStatus.Confirmed) {
      return this.fail("BOOKINGS.ERRORS.NOT_ALLOWED", 409);
    }
    if (!canCancelBooking(booking, now)) return this.fail("BOOKINGS.ERRORS.ALREADY_ENDED", 409);

    booking.status = BookingStatus.Cancelled;
    // a booking paid fully with points has no money to give back: its points return instead
    const paid = bookingTotal(booking);
    booking.refund =
      paid > 0 ? { status: RefundStatus.Waiting, amount: paid, feeAmount: null } : null;
    // the refund goes back automatically (always succeeds in the mock)
    if (booking.cardPayment) settleCardRefund(booking, now);
    booking.cancellation = {
      cancelledAt: now.toISOString(),
      cancelledByBranch: true,
      cancelledByName: MOCK_STAFF_NAME,
      reason: null,
      note: text,
    };
    return mockReply(null, "Booking Updated Successfully");
  }

  /** Confirmed → NoShow after the start time; the price minus the no-show fee is refunded. */
  markNoShow(id: number): Observable<ApiResponse<null>> {
    const now = new Date();
    this.db.settleBookings(now);

    const booking = this.db.bookings.find((b) => b.id === id);
    if (!booking) return this.fail("BOOKINGS.ERRORS.NOT_FOUND", 404);
    if (booking.status !== BookingStatus.Confirmed) {
      return this.fail("BOOKINGS.ERRORS.NOT_ALLOWED", 409);
    }
    if (!canCompleteBooking(booking, now)) return this.fail("BOOKINGS.ERRORS.NOT_STARTED", 409);
    // A session that was started can't be a no-show any more.
    if (!canNoShowBooking(booking, now)) return this.fail("BOOKINGS.ERRORS.NOT_ALLOWED", 409);

    booking.status = BookingStatus.NoShow;
    // the fee is the one in Settings at the moment the booking is marked missed; points used are
    // kept and nothing was paid for a booking paid fully with points → no refund
    booking.refund =
      bookingTotal(booking) > 0
        ? {
            status: RefundStatus.Waiting,
            ...noShowRefund(bookingTotal(booking), this.db.settings.noShowFeePercent),
          }
        : null;
    // the refund (price minus the no-show fee) goes back automatically
    if (booking.cardPayment) settleCardRefund(booking, now);
    return mockReply(null, "Booking Updated Successfully");
  }

  /**
   * Moves a Confirmed booking that hasn't ended to another barber of the same branch.
   * The new barber must be active, present today (when the booking is today) and free at that time.
   * (The real API also counts the travel time of Home bookings; the mock doesn't.)
   */
  reassignBarber(id: number, barberId: number): Observable<ApiResponse<null>> {
    const now = new Date();
    this.db.settleBookings(now);

    const booking = this.db.bookings.find((b) => b.id === id);
    if (!booking) return this.fail("BOOKINGS.ERRORS.NOT_FOUND", 404);

    const barber = this.db.barbers.find((b) => b.id === barberId);
    if (!barber) return mockInvalid(this.notify, "BarberId", "BOOKINGS.ERRORS.BARBER_NOT_FOUND");
    if (barber.branchId !== booking.branchId) {
      return mockInvalid(this.notify, "BarberId", "BOOKINGS.ERRORS.BARBER_OTHER_BRANCH");
    }

    if (booking.status !== BookingStatus.Confirmed) {
      return this.fail("BOOKINGS.ERRORS.NOT_ALLOWED", 409);
    }
    if (!canCancelBooking(booking, now)) return this.fail("BOOKINGS.ERRORS.ALREADY_ENDED", 409);
    if (barber.id === booking.barberId) return mockReply(null, "Booking Updated Successfully");

    if (!this.isBarberFree(barber.id, booking)) {
      return this.fail("BOOKINGS.ERRORS.BARBER_UNAVAILABLE", 409);
    }

    booking.barberId = barber.id;
    return mockReply(null, "Booking Updated Successfully");
  }

  // ----------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------

  /** Active, working at that time, and no other open booking overlapping. */
  private isBarberFree(barberId: number, booking: MockBooking): boolean {
    const barber = this.db.barbers.find((b) => b.id === barberId);
    if (!barber?.isActive) return false;

    const hours = this.db.branches.find((b) => b.id === barber.branchId)?.workingHours ?? [];
    const date = booking.startAt.slice(0, 10);
    const minutes = toMinutes(booking.startAt.slice(11, 16));
    const working = workingWindows(
      date,
      this.db.barberWorkingHours[barberId] ?? defaultWeek(),
      openEveryDay(hours),
      this.db.barberTimeOff.filter((l) => l.barberId === barberId),
    ).some((w) => minutes >= w.start && minutes < w.end);
    if (!working) return false;

    const end = bookingEndAt(booking);
    return !this.db.bookings.some(
      (b) =>
        b.id !== booking.id &&
        b.barberId === barberId &&
        b.status === BookingStatus.Confirmed &&
        b.startAt < end &&
        bookingEndAt(b) > booking.startAt,
    );
  }

  private fail(key: string, status: number): Observable<never> {
    return mockFail(this.notify, this.translate.instant(key), status);
  }

  /**
   * Today: any status on today's branch working day. Upcoming: Confirmed that haven't ended. Past: everything else.
   */
  private inTab(b: MockBooking, tab: BookingTab, today: string, now: Date): boolean {
    switch (tab) {
      case BookingTab.Today:
        return bookingDay(b.startAt) === today;
      case BookingTab.Upcoming:
        return isUpcomingBooking(b, now);
      case BookingTab.Past:
        return !isUpcomingBooking(b, now);
      default:
        return true;
    }
  }

  /** Booking number (`#OD-000482`, `OD-000482` or `482`), customer name or phone. */
  private matchesSearch(b: MockBooking, term: string): boolean {
    const customer = this.db.customers.find((c) => c.id === b.customerId);
    const digits = term.replace(/[^\d]/g, "");
    const number = b.bookingNumber.toLowerCase();

    return (
      number.includes(term) ||
      (/^\d+$/.test(term) && Number(term) === b.id) ||
      !!customer?.fullName.toLowerCase().includes(term) ||
      (digits.length >= 3 && !!customer?.phoneNumber.replace(/[^\d]/g, "").includes(digits))
    );
  }

  private toListItem(b: MockBooking, now: Date): BookingListItem {
    const customer = this.db.customers.find((c) => c.id === b.customerId);
    const barber = this.db.barbers.find((x) => x.id === b.barberId);

    return {
      id: b.id,
      bookingNumber: b.bookingNumber,
      startAt: b.startAt,
      customer: {
        fullName: customer?.fullName ?? "",
        phoneNumber: customer?.phoneNumber ?? "",
      },
      items: b.items.map((i) => ({ nameAr: i.nameAr, nameEn: i.nameEn })),
      barber: { fullName: barber?.fullName ?? "" },
      type: b.type,
      status: b.status,
      isInProgress: isBookingInProgress(b, now),
      payment: { method: b.paymentMethod, totalPrice: bookingTotal(b) },
      refund: b.refund ? { ...b.refund } : null,
    };
  }

  private toDetails(b: MockBooking, now: Date): BookingDetails {
    const customer = this.db.customers.find((c) => c.id === b.customerId);
    const barber = this.db.barbers.find((x) => x.id === b.barberId);
    const chair = b.chairId === null ? null : this.db.chairs.find((c) => c.id === b.chairId);
    const branch = this.db.branches.find((x) => x.id === b.branchId);

    return {
      id: b.id,
      bookingNumber: b.bookingNumber,
      status: b.status,
      isInProgress: isBookingInProgress(b, now),
      type: b.type,
      startAt: b.startAt,
      startedAt: b.startedAt ?? null,
      durationMinutes: bookingDuration(b),
      barber: {
        id: b.barberId,
        fullName: barber?.fullName ?? "",
        averageRating: RATINGS[b.barberId % RATINGS.length],
      },
      chair: chair ? { id: chair.id, name: chair.name } : null,
      branch: { id: b.branchId, nameAr: branch?.nameAr ?? "", nameEn: branch?.nameEn ?? "" },
      homeAddress: b.homeAddress,
      homeAddressNotes: b.homeAddressNotes,
      homeLocation: b.homeLocation ? { ...b.homeLocation } : null,
      items: b.items.map((i) => ({
        nameAr: i.nameAr,
        nameEn: i.nameEn,
        durationMinutes: i.durationMinutes,
        price: i.price,
      })),
      payment: {
        method: b.paymentMethod,
        subtotal: bookingSubtotal(b),
        couponCode: b.couponCode,
        couponDiscount: b.couponDiscount,
        pointsUsed: b.pointsUsed,
        pointsDiscount: b.pointsDiscount,
        totalPrice: bookingTotal(b),
        card: b.cardPayment ? { ...b.cardPayment } : null,
      },
      customer: {
        fullName: customer?.fullName ?? "",
        phoneNumber: customer?.phoneNumber ?? "",
        id: b.customerId,
        ...customerStats(this.db.bookings, b.customerId),
      },
      refund: b.refund ? { ...b.refund } : null,
      cancellation: b.cancellation ? { ...b.cancellation } : null,
      actions: {
        canStart: canStartBooking(b, now),
        canComplete: canCompleteBooking(b, now),
        canNoShow: canNoShowBooking(b, now),
        canRetryCardRefund:
          b.cardPayment?.status === CardPaymentStatus.RefundFailed && !isManualRefundOnly(b),
        canMarkCardRefunded: b.cardPayment?.status === CardPaymentStatus.RefundFailed,
        canCancel: canCancelBooking(b, now),
        canReassign: canCancelBooking(b, now),
      },
    };
  }
}
