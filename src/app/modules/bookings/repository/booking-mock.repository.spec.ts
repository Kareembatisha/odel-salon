import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";

import en from "../../../../assets/i18n/en.json";
import { bookingTotal, isManualRefundOnly } from "@core/mock/mock-bookings";
import { MockBooking, MockDb } from "@core/mock/mock-db";
import { defaultWeek } from "@modules/barbers/utils/barber-schedule.util";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  BookingListItem,
  BookingStatus,
  BookingTab,
  BookingType,
  CardPaymentStatus,
  PaymentMethod,
  RefundStatus,
} from "../model/booking.model";
import { BookingDetailsSchema, BookingListItemSchema } from "../model/booking.schema";
import { SettingsMockRepository } from "../../settings/repository/settings-mock.repository";
import { toDraft, toUpdatePayload } from "../../settings/utils/settings-payload.util";
import { addMinutesToStartAt, cairoNow } from "@shared/utils/booking-dates.util";
import { BookingMockRepository } from "./booking-mock.repository";

// 12:00 in Cairo (UTC+2 in November): every relative seed offset stays inside this one day.
const NOW = new Date("2026-11-13T10:00:00Z");
const TODAY = "2026-11-13";

describe("BookingMockRepository", () => {
  let repo: BookingMockRepository;
  let db: MockDb;
  let warning: ReturnType<typeof vi.spyOn>;

  /** Resolves a mock response past its simulated latency. */
  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }

  async function failure(obs: Observable<unknown>): Promise<{ status: number; message: string }> {
    try {
      await settle(obs);
    } catch (e) {
      return e as { status: number; message: string };
    }
    throw new Error("expected the call to fail");
  }

  const page = (q: Partial<Parameters<BookingMockRepository["getBookings"]>[0]> = {}) =>
    settle(repo.getBookings({ pageNumber: 1, pageSize: 100, branchId: 1, ...q }));

  const numbersOf = (res: ApiResponse<BookingListItem[]>) => res.data!.map((b) => b.bookingNumber);
  const first = (pred: (b: MockBooking) => boolean) => db.bookings.find(pred)!;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
    repo = TestBed.inject(BookingMockRepository);
    db = TestBed.inject(MockDb);
    warning = vi.spyOn(TestBed.inject(NotificationService), "warning");
  });

  afterEach(() => vi.useRealTimers());

  describe("getBookings — paging and counters", () => {
    it("pages the selected branch, newest first (the 'All' tab)", async () => {
      const res = await settle(repo.getBookings({ pageNumber: 1, pageSize: 4, branchId: 1 }));

      expect(res.data).toHaveLength(4);
      expect(res.meta).toMatchObject({
        currentPage: 1,
        pageSize: 4,
        totalPages: 3,
        totalCount: 11,
        hasPreviousPage: false,
        hasNextPage: true,
      });
      const starts = res.data!.map((b) => b.startAt);
      expect(starts).toEqual([...starts].sort().reverse());
    });

    it("serves the last page with what is left", async () => {
      const res = await settle(repo.getBookings({ pageNumber: 3, pageSize: 4, branchId: 1 }));

      expect(res.data).toHaveLength(3);
      expect(res.meta).toMatchObject({ currentPage: 3, hasPreviousPage: true, hasNextPage: false });
    });

    it("clamps the page size to 100 and to at least 1", async () => {
      expect((await page({ pageSize: 500, branchId: undefined })).meta!.pageSize).toBe(100);
      expect((await page({ pageSize: 0 })).meta!.pageSize).toBe(1);
    });

    it("gives the Today counter of the selected branch", async () => {
      const res = await page();
      const inBranch = db.bookings.filter((b) => b.branchId === 1);

      expect(res.meta!.additionalData).toEqual({
        todayCount: inBranch.filter((b) => b.startAt.startsWith(TODAY)).length,
      });
    });

    it("does not let the other filters or the search move the counters", async () => {
      const all = (await page()).meta!.additionalData;

      const filtered = await page({
        tab: BookingTab.Past,
        type: BookingType.Vip,
        statuses: [BookingStatus.Completed],
        search: "ahmed",
      });

      expect(filtered.meta!.additionalData).toEqual(all);
    });

    it("counts another branch on its own, and every branch when none is selected", async () => {
      expect((await page({ branchId: 2 })).meta!.totalCount).toBe(0); // the seed has none there
      expect((await page({ branchId: undefined })).meta!.totalCount).toBe(11);
      expect((await page({ branchId: 2 })).meta!.additionalData).toMatchObject({
        todayCount: db.bookings.filter((b) => b.branchId === 2 && b.startAt.startsWith(TODAY))
          .length,
      });
    });
  });

  describe("getBookings — tabs", () => {
    it("Today: the branch's bookings of today, soonest first", async () => {
      const res = await page({ tab: BookingTab.Today });

      expect(res.data).toHaveLength(db.bookings.filter((b) => b.startAt.startsWith(TODAY)).length);
      expect(res.data!.every((b) => b.startAt.startsWith(TODAY))).toBe(true);
      const starts = res.data!.map((b) => b.startAt);
      expect(starts).toEqual([...starts].sort());
    });

    it("Upcoming: Confirmed bookings that haven't ended, soonest first", async () => {
      const res = await page({ tab: BookingTab.Upcoming });

      expect(res.data).toHaveLength(5); // 3 to come + 1 in progress + 1 paid with points
      expect(res.data!.every((b) => b.status === BookingStatus.Confirmed)).toBe(true);
      const starts = res.data!.map((b) => b.startAt);
      expect(starts).toEqual([...starts].sort());
    });

    it("Past: everything else, newest first — and Upcoming + Past add up to All", async () => {
      const past = await page({ tab: BookingTab.Past });
      const upcoming = await page({ tab: BookingTab.Upcoming });

      expect(past.data).toHaveLength(6);
      expect(past.data!.length + upcoming.data!.length).toBe(11);
      const starts = past.data!.map((b) => b.startAt);
      expect(starts).toEqual([...starts].sort().reverse());
      expect(past.data!.some((b) => b.status === BookingStatus.Cancelled)).toBe(true);
    });

    it("treats the default tab as All", async () => {
      expect((await page()).meta!.totalCount).toBe(
        (await page({ tab: BookingTab.All })).meta!.totalCount,
      );
    });
  });

  describe("getBookings — filters", () => {
    it("filters by barber", async () => {
      const barber = db.barbers.find((b) => b.branchId === 1 && b.isActive)!;
      const res = await page({ barberId: barber.id });

      expect(res.data!.length).toBeGreaterThan(0);
      expect(res.data!.every((b) => b.barber.fullName === barber.fullName)).toBe(true);
    });

    it("filters by type", async () => {
      const res = await page({ type: BookingType.Vip });

      expect(res.data!.length).toBeGreaterThan(0);
      expect(res.data!.every((b) => b.type === BookingType.Vip)).toBe(true);
      expect((await page({ type: BookingType.Home })).data).toEqual([]); // Zamalek has no Home
    });

    it("filters by several statuses at once", async () => {
      const res = await page({ statuses: [BookingStatus.Cancelled, BookingStatus.NoShow] });

      expect(res.data!.length).toBeGreaterThan(0);
      expect(
        res.data!.every((b) => [BookingStatus.Cancelled, BookingStatus.NoShow].includes(b.status)),
      ).toBe(true);
    });

    it("filters by one status", async () => {
      const res = await page({ statuses: [BookingStatus.Confirmed] });

      expect(res.data).toHaveLength(5);
    });

    it("filters by an inclusive date range", async () => {
      const yesterday = await page({ dateFrom: "2026-11-12", dateTo: "2026-11-12" });
      const span = await page({ dateFrom: "2026-11-11", dateTo: "2026-11-12" });

      expect(yesterday.data!.length).toBeGreaterThan(0);
      expect(yesterday.data!.every((b) => b.startAt.startsWith("2026-11-12"))).toBe(true);
      expect(span.data!.length).toBeGreaterThan(yesterday.data!.length);
      expect(
        (await page({ dateFrom: "2026-11-14" })).data!.every((b) => b.startAt >= "2026-11-14"),
      ).toBe(true);
    });

    it("answers 400 when the end date is before the start date", async () => {
      const error = await failure(
        repo.getBookings({
          pageNumber: 1,
          pageSize: 20,
          dateFrom: "2026-11-13",
          dateTo: "2026-11-12",
        }),
      );

      expect(error.status).toBe(400);
      expect(warning).toHaveBeenCalledWith(
        "VALIDATION_FIELDS.DateTo",
        "BOOKINGS.ERRORS.INVALID_DATE_RANGE",
      );
    });

    it("filters by payment method; 0 (Card) is a filter, not 'all'", async () => {
      const count = (m: PaymentMethod) => db.bookings.filter((b) => b.paymentMethod === m).length;
      const card = await page({ paymentMethods: [PaymentMethod.Card] });
      const wallet = await page({ paymentMethods: [PaymentMethod.Wallet] });
      const points = await page({ paymentMethods: [PaymentMethod.Points] });
      const two = await page({ paymentMethods: [PaymentMethod.Card, PaymentMethod.Wallet] });

      expect(card.data).toHaveLength(count(PaymentMethod.Card));
      expect(card.data!.every((b) => b.payment.method === PaymentMethod.Card)).toBe(true);
      expect(wallet.data).toHaveLength(count(PaymentMethod.Wallet));
      expect(points.data).toHaveLength(count(PaymentMethod.Points));
      expect(two.data).toHaveLength(count(PaymentMethod.Card) + count(PaymentMethod.Wallet));
      expect(card.data!.length).toBeGreaterThan(0);
      expect((await page()).data!.length).toBe(11);
    });

    it("combines filters (all of them must match)", async () => {
      const res = await page({
        tab: BookingTab.Past,
        type: BookingType.Regular,
        statuses: [BookingStatus.Completed],
      });

      expect(res.data!.length).toBeGreaterThan(0);
      expect(
        res.data!.every(
          (b) => b.type === BookingType.Regular && b.status === BookingStatus.Completed,
        ),
      ).toBe(true);
    });
  });

  describe("getBookings — search", () => {
    it.each(["OD-000401", "#OD-000401", "od-000401", "401"])(
      "finds a booking by its number: %j",
      async (term) => {
        const res = await page({ search: term });

        expect(numbersOf(res)).toContain("OD-000401");
      },
    );

    it("finds by customer name, ignoring case", async () => {
      const res = await page({ search: "AHMED hassan" });

      expect(res.data!.length).toBeGreaterThan(0);
      expect(res.data!.every((b) => b.customer.fullName === "Ahmed Hassan")).toBe(true);
    });

    it("finds by phone, with or without +20 and spaces", async () => {
      for (const term of ["+201001234567", "1001234567", "+20 100 123 4567"]) {
        const res = await page({ search: term });
        expect(res.data!.length, term).toBeGreaterThan(0);
        expect(res.data!.every((b) => b.customer.phoneNumber === "+201001234567")).toBe(true);
      }
    });

    it("returns nothing for a term that matches nothing, and ignores a blank one", async () => {
      expect((await page({ search: "zzzzzz" })).data).toEqual([]);
      expect((await page({ search: "   " })).data).toHaveLength(11);
    });
  });

  describe("getBookings — the list item", () => {
    it("carries what the table shows", async () => {
      const res = await page({ search: "OD-000401" });
      const item = res.data![0];

      expect(item).toMatchObject({
        id: 401,
        bookingNumber: "OD-000401",
        type: BookingType.Regular,
        status: BookingStatus.Confirmed,
        isInProgress: false,
        refund: null,
      });
      expect(item.customer).toEqual({ fullName: "Ahmed Hassan", phoneNumber: "+201001234567" });
      expect(item.items.map((i) => i.nameEn)).toEqual(
        first((b) => b.id === 401).items.map((i) => i.nameEn),
      );
      expect(item.items[0].nameAr).toBeTruthy();
      expect(item.barber.fullName).toBeTruthy();
      expect(item.payment.totalPrice).toBe(bookingTotal(first((b) => b.id === 401)));
    });

    it("marks exactly the booking that is under way as 'in progress'", async () => {
      const started = (await page()).data!.filter((b) => b.isInProgress);

      expect(started).toHaveLength(1);
      expect(started[0].status).toBe(BookingStatus.Confirmed);
    });

    it("carries the refund of a missed booking with its fee", async () => {
      const missed = (await page({ statuses: [BookingStatus.NoShow] })).data!;

      expect(missed.length).toBeGreaterThan(0);
      for (const b of missed) {
        expect(b.refund!.feeAmount).toBeCloseTo(b.payment.totalPrice * 0.2, 2);
      }
    });

    it("hands out a copy: editing a result never changes the stored booking", async () => {
      const item = (await page({ search: "OD-000407" })).data![0];
      item.refund!.amount = 0;

      expect(first((b) => b.id === 407).refund!.amount).toBeGreaterThan(0);
    });
  });

  describe("getBookingById", () => {
    it("returns the full details of a booking", async () => {
      const stored = first((b) => b.id === 403); // the one in progress
      const res = await settle(repo.getBookingById(403));
      const d = res.data!;

      expect(res.status).toBe(true);
      expect(d).toMatchObject({
        id: 403,
        bookingNumber: "OD-000403",
        status: BookingStatus.Confirmed,
        isInProgress: true,
        type: BookingType.Regular,
        startAt: stored.startAt,
        durationMinutes: 45,
        homeAddress: null,
        homeAddressNotes: null,
        homeLocation: null,
        refund: null,
      });
      expect(d.branch).toEqual({ id: 1, nameAr: "الزمالك", nameEn: "Zamalek" });
      expect(d.chair!.name).toMatch(/^R\d$/);
      expect(d.items).toHaveLength(2);
      expect(d.items[0]).toMatchObject({ nameEn: "Haircut", durationMinutes: 30 });
      expect(d.payment.totalPrice).toBe(bookingTotal(stored));
      expect(d.payment.subtotal).toBe(d.payment.totalPrice);
      expect(d.items.reduce((s, i) => s + i.price, 0)).toBe(d.payment.totalPrice);
    });

    it("counts the customer's completed and missed bookings across all branches", async () => {
      const d = (await settle(repo.getBookingById(401))).data!;
      const mine = db.bookings.filter((b) => b.customerId === d.customer.id);

      expect(d.customer.id).toBeGreaterThan(0);
      expect(d.customer.visitsCount).toBe(
        mine.filter((b) => b.status === BookingStatus.Completed).length,
      );
      expect(d.customer.noShowCount).toBe(
        mine.filter((b) => b.status === BookingStatus.NoShow).length,
      );
    });

    it("gives a Home booking an address and no chair", async () => {
      const home = first((b) => b.id === 401);
      home.type = BookingType.Home;
      home.chairId = null;
      home.homeAddress = "14 Al Nozha St, Heliopolis, Cairo";
      home.homeAddressNotes = "Ring the bell twice";
      home.homeLocation = { latitude: 30.0561, longitude: 31.3439 };

      const d = (await settle(repo.getBookingById(home.id))).data!;

      expect(d.chair).toBeNull();
      expect(d.homeAddress).toBe("14 Al Nozha St, Heliopolis, Cairo");
      expect(d.homeAddressNotes).toBe("Ring the bell twice");
      expect(d.homeLocation).toEqual({ latitude: 30.0561, longitude: 31.3439 });
    });

    it("has no notes and no pin for a booking that isn't a home visit", async () => {
      const regular = first((b) => b.type !== BookingType.Home);

      const d = (await settle(repo.getBookingById(regular.id))).data!;

      expect(d.homeAddressNotes).toBeNull();
      expect(d.homeLocation).toBeNull();
    });

    it("gives the barber a rating, or none while they have no reviews", async () => {
      const ratings = new Set<number | null>();
      for (const b of db.bookings) {
        ratings.add((await settle(repo.getBookingById(b.id))).data!.barber.averageRating);
      }

      expect(ratings.has(null)).toBe(true);
      expect([...ratings].some((r) => typeof r === "number" && r >= 4 && r <= 5)).toBe(true);
    });

    it("offers 'End session' only to a booking that is Confirmed and has started", async () => {
      const started = (await settle(repo.getBookingById(403))).data!;
      const future = (await settle(repo.getBookingById(402))).data!;
      const done = (await settle(repo.getBookingById(404))).data!;

      expect(started.actions.canComplete).toBe(true);
      expect(future.actions.canComplete).toBe(false);
      expect(done.actions.canComplete).toBe(false);
    });

    it("offers the refund actions only for a failed online refund — a manual-only wallet gets no retry", async () => {
      const card = (await settle(repo.getBookingById(411))).data!;
      const wallet = (await settle(repo.getBookingById(407))).data!;
      const refunded = (await settle(repo.getBookingById(406))).data!;

      expect(card.payment.card).toMatchObject({ status: CardPaymentStatus.RefundFailed });
      expect(card.actions).toMatchObject({ canRetryCardRefund: true, canMarkCardRefunded: true });
      expect(wallet.payment.card).toMatchObject({ status: CardPaymentStatus.RefundFailed });
      expect(wallet.actions).toMatchObject({
        canRetryCardRefund: false,
        canMarkCardRefunded: true,
      });
      expect(refunded.actions).toMatchObject({
        canRetryCardRefund: false,
        canMarkCardRefunded: false,
      });
      expect(isManualRefundOnly(first((b) => b.id === 407))).toBe(true);
    });

    it("shows a wallet payment with its type and last digits in the card section", async () => {
      const d = (await settle(repo.getBookingById(402))).data!;

      expect(d.payment.method).toBe(PaymentMethod.Wallet);
      expect(d.payment.card).toMatchObject({
        cardBrand: "VodafoneCash",
        status: CardPaymentStatus.Paid,
      });
      expect(d.payment.card!.cardLast4).toMatch(/^\d{4}$/);
    });

    it("answers a status:false 404 body (no toast) when the booking doesn't exist", async () => {
      const res = await settle(repo.getBookingById(999999));

      expect(res).toMatchObject({ status: false, statusCode: 404, data: null });
      expect(warning).not.toHaveBeenCalled();
    });
  });

  describe("startBooking", () => {
    it("starts a Confirmed booking in its window: it is marked started and can't be missed any more", async () => {
      const before = (await settle(repo.getBookingById(403))).data!;
      expect(before.actions.canStart).toBe(true);
      expect(before.startedAt).toBeNull();

      const res = await settle(repo.startBooking(403));

      expect(res).toMatchObject({
        status: true,
        message: "Booking Updated Successfully",
        data: null,
      });
      const after = (await settle(repo.getBookingById(403))).data!;
      expect(after.startedAt).not.toBeNull();
      expect(after.status).toBe(BookingStatus.Confirmed);
      expect(after.actions.canStart).toBe(false);
      expect(after.actions.canNoShow).toBe(false);
      expect(after.actions.canComplete).toBe(true);
      expect((await failure(repo.markNoShow(403))).status).toBe(409);
      // ...but it can still be ended.
      expect((await settle(repo.completeBooking(403))).status).toBe(true);
    });

    it("answers 409 when it has already started", async () => {
      await settle(repo.startBooking(403));

      expect((await failure(repo.startBooking(403))).status).toBe(409);
    });

    it("answers 409 when the booking isn't Confirmed", async () => {
      for (const id of [404, 406]) {
        const error = await failure(repo.startBooking(id));
        expect(error.status).toBe(409);
        expect(error.message).toBe("This action isn’t allowed for the booking’s current status.");
      }
    });

    it("answers 409 when it is more than 15 minutes too early — and changes nothing", async () => {
      const clock = cairoNow(NOW);
      const early = db.bookings.find(
        (b) =>
          b.status === BookingStatus.Confirmed &&
          (addMinutesToStartAt(b.startAt, -15) ?? b.startAt) > clock,
      )!;
      expect(early).toBeDefined();

      const error = await failure(repo.startBooking(early.id));

      expect(error.status).toBe(409);
      expect(early.startedAt ?? null).toBeNull();
    });

    it("answers 404 for a booking that doesn't exist", async () => {
      expect((await failure(repo.startBooking(999999))).status).toBe(404);
    });
  });

  describe("completeBooking", () => {
    it("ends a started, Confirmed booking", async () => {
      const res = await settle(repo.completeBooking(403));

      expect(res).toMatchObject({
        status: true,
        message: "Booking Updated Successfully",
        data: null,
      });
      expect(first((b) => b.id === 403).status).toBe(BookingStatus.Completed);
      const d = (await settle(repo.getBookingById(403))).data!;
      expect(d.status).toBe(BookingStatus.Completed);
      expect(d.isInProgress).toBe(false);
      expect(d.actions.canComplete).toBe(false);
    });

    it("answers 409 before the start time — and changes nothing", async () => {
      const error = await failure(repo.completeBooking(402));

      expect(error.status).toBe(409);
      expect(error.message).toBe("This booking hasn’t started yet.");
      expect(warning).toHaveBeenCalledWith("This booking hasn’t started yet.");
      expect(first((b) => b.id === 402).status).toBe(BookingStatus.Confirmed);
    });

    it("answers 409 when the booking isn't Confirmed", async () => {
      for (const id of [404, 406]) {
        // 404 is already completed, 406 was cancelled
        const error = await failure(repo.completeBooking(id));
        expect(error.status).toBe(409);
        expect(error.message).toBe("This action isn’t allowed for the booking’s current status.");
      }
      expect(first((b) => b.id === 404).status).toBe(BookingStatus.Completed);
    });

    it("answers 404 for a booking that doesn't exist", async () => {
      const error = await failure(repo.completeBooking(999999));

      expect(error.status).toBe(404);
      expect(error.message).toBe("This booking no longer exists.");
    });

    it("can't end the same booking twice", async () => {
      await settle(repo.completeBooking(403));

      expect((await failure(repo.completeBooking(403))).status).toBe(409);
    });

    it("lets a barber leave once their last open booking is ended", async () => {
      const barberId = first((b) => b.id === 403).barberId;
      const before = db.upcomingBookingsCount(barberId, NOW);

      await settle(repo.completeBooking(403));

      expect(db.upcomingBookingsCount(barberId, NOW)).toBe(before - 1);
    });
  });

  describe("cancelBooking (by the branch)", () => {
    it("cancels a card booking: Cancelled, the full amount goes back to the card at once, and who / why is on record", async () => {
      const total = bookingTotal(first((b) => b.id === 401));

      const res = await settle(repo.cancelBooking(401, "  The barber is sick  "));

      expect(res).toMatchObject({
        status: true,
        message: "Booking Updated Successfully",
        data: null,
      });
      const stored = first((b) => b.id === 401);
      expect(stored.status).toBe(BookingStatus.Cancelled);
      expect(stored.refund).toEqual({
        status: RefundStatus.Sent,
        amount: total,
        feeAmount: null,
      });
      expect(stored.cardPayment).toMatchObject({ status: CardPaymentStatus.Refunded });
      expect(stored.cancellation).toMatchObject({
        cancelledByBranch: true,
        reason: null,
        note: "The barber is sick",
      });
      const d = (await settle(repo.getBookingById(401))).data!;
      expect(d.cancellation?.cancelledByName).toBeTruthy();
      expect(d.actions).toMatchObject({ canCancel: false, canMarkCardRefunded: false });
    });

    it("cancels a wallet booking the same way", async () => {
      await settle(repo.cancelBooking(402, "Branch closed"));

      const stored = first((b) => b.id === 402);
      expect(stored.status).toBe(BookingStatus.Cancelled);
      expect(stored.cardPayment).toMatchObject({ status: CardPaymentStatus.Refunded });
    });

    it("also cancels a booking that is in progress", async () => {
      await settle(repo.cancelBooking(403, "The customer asked by phone"));

      expect(first((b) => b.id === 403).status).toBe(BookingStatus.Cancelled);
    });

    it("answers 400 for an empty or too long reason — and changes nothing", async () => {
      for (const reason of ["", "   ", "x".repeat(501)]) {
        expect((await failure(repo.cancelBooking(401, reason))).status).toBe(400);
      }
      expect(first((b) => b.id === 401).status).toBe(BookingStatus.Confirmed);
    });

    it("accepts a reason of exactly 500 characters", async () => {
      await settle(repo.cancelBooking(401, "x".repeat(500)));

      expect(first((b) => b.id === 401).status).toBe(BookingStatus.Cancelled);
    });

    it("answers 409 when the booking isn't Confirmed", async () => {
      const error = await failure(repo.cancelBooking(404, "Too late")); // completed

      expect(error.status).toBe(409);
      expect(error.message).toBe("This action isn’t allowed for the booking’s current status.");
    });

    it("answers 409 once the booking has ended", async () => {
      first((b) => b.id === 402).startAt = "2026-11-13T10:00:00"; // ended, not yet auto-completed

      const error = await failure(repo.cancelBooking(402, "Too late"));

      expect(error.status).toBe(409);
      expect(error.message).toBe("This booking has already ended.");
    });

    it("answers 404 for a booking that doesn't exist", async () => {
      expect((await failure(repo.cancelBooking(999999, "Why"))).status).toBe(404);
    });

    it("can't cancel the same booking twice", async () => {
      await settle(repo.cancelBooking(401, "First"));

      expect((await failure(repo.cancelBooking(401, "Second"))).status).toBe(409);
    });
  });

  describe("details carry the ids Change barber needs", () => {
    it("gives branch.id, barber.id and chair.id, and canReassign", async () => {
      const b = first((x) => x.id === 402);

      const d = (await settle(repo.getBookingById(402))).data!;

      expect(d.branch.id).toBe(b.branchId);
      expect(d.barber.id).toBe(b.barberId);
      expect(d.chair?.id).toBe(b.chairId);
      expect(d.actions.canReassign).toBe(true);
    });

    it("canReassign follows the same rule as canCancel: open and not ended", async () => {
      const completed = (await settle(repo.getBookingById(404))).data!;
      expect(completed.actions).toMatchObject({ canCancel: false, canReassign: false });

      first((b) => b.id === 402).startAt = "2026-11-13T10:00:00"; // ended, not yet auto-completed
      const ended = (await settle(repo.getBookingById(402))).data!;
      expect(ended.actions).toMatchObject({ canCancel: false, canReassign: false });
    });

    it("a Home booking has no chair id", async () => {
      const home = db.bookings.find((b) => b.chairId === null);
      if (!home) return;

      expect((await settle(repo.getBookingById(home.id))).data!.chair).toBeNull();
    });
  });

  describe("markNoShow", () => {
    it("marks a started, Confirmed booking as missed: the price minus the fee is owed", async () => {
      const total = bookingTotal(first((b) => b.id === 403));

      const res = await settle(repo.markNoShow(403));

      expect(res).toMatchObject({ status: true, data: null });
      const stored = first((b) => b.id === 403);
      expect(stored.status).toBe(BookingStatus.NoShow);
      const fee = Math.round(total * 20) / 100;
      expect(stored.refund).toEqual({
        status: RefundStatus.Sent, // a card goes back to the card at once
        amount: Math.round((total - fee) * 100) / 100,
        feeAmount: fee,
      });
      const d = (await settle(repo.getBookingById(403))).data!;
      expect(d.actions).toMatchObject({ canComplete: false, canMarkCardRefunded: false });
    });

    describe("follows Settings → Penalty after booking time", () => {
      const savePenalty = async (percent: number) => {
        const settings = TestBed.inject(SettingsMockRepository);
        await settle(
          settings.updateSettings({
            ...toUpdatePayload(toDraft(db.settings)),
            noShowFeePercent: percent,
          }),
        );
      };

      it("charges the percent set at the moment the booking is marked missed", async () => {
        await savePenalty(50);
        const total = bookingTotal(first((b) => b.id === 403));

        await settle(repo.markNoShow(403));

        expect(first((b) => b.id === 403).refund).toMatchObject({
          feeAmount: total / 2,
          amount: total / 2,
        });
      });

      it("0% refunds everything, 100% nothing", async () => {
        await savePenalty(0);
        await settle(repo.markNoShow(403));
        expect(first((b) => b.id === 403).refund).toMatchObject({ feeAmount: 0 });

        const total = bookingTotal(first((b) => b.id === 403));
        expect(first((b) => b.id === 403).refund!.amount).toBe(total);
      });

      it("leaves the bookings already marked missed with the fee they were charged", async () => {
        const alreadyMissed = db.bookings.filter((b) => b.status === BookingStatus.NoShow);
        const before = alreadyMissed.map((b) => ({ ...b.refund }));
        expect(alreadyMissed.length).toBeGreaterThan(0);

        await savePenalty(90);

        expect(alreadyMissed.map((b) => ({ ...b.refund }))).toEqual(before);
      });
    });

    it("answers 409 before the start time — and changes nothing", async () => {
      const error = await failure(repo.markNoShow(402));

      expect(error.status).toBe(409);
      expect(error.message).toBe("This booking hasn’t started yet.");
      expect(first((b) => b.id === 402).status).toBe(BookingStatus.Confirmed);
    });

    it("answers 409 when the booking isn't Confirmed", async () => {
      for (const id of [404, 406]) {
        expect((await failure(repo.markNoShow(id))).status).toBe(409);
      }
    });

    it("answers 404 for a booking that doesn't exist", async () => {
      expect((await failure(repo.markNoShow(999999))).status).toBe(404);
    });
  });

  describe("reassignBarber", () => {
    /** A free, active barber of the booking's branch, working the branch hours. */
    function freeBarber(branchId: number, over: Record<string, unknown> = {}) {
      const barber = {
        ...db.barbers[0],
        id: 9001,
        fullName: "Test Barber",
        branchId,
        isActive: true,
        ...over,
      };
      db.barbers.push(barber);
      return barber;
    }

    it("moves a Confirmed booking to a free barber of its branch (nothing else changes)", async () => {
      const booking = first((b) => b.id === 401);
      const { startAt, chairId } = booking;
      const barber = freeBarber(booking.branchId);

      const res = await settle(repo.reassignBarber(401, barber.id));

      expect(res).toMatchObject({
        status: true,
        message: "Booking Updated Successfully",
        data: null,
      });
      expect(booking.barberId).toBe(barber.id);
      expect(booking.status).toBe(BookingStatus.Confirmed);
      expect(booking.startAt).toBe(startAt);
      expect(booking.chairId).toBe(chairId);
      expect((await settle(repo.getBookingById(401))).data!.barber.fullName).toBe("Test Barber");
    });

    it("answers 200 without changes for the barber it already has", async () => {
      const booking = first((b) => b.id === 401);
      const before = booking.barberId;

      await settle(repo.reassignBarber(401, before));

      expect(booking.barberId).toBe(before);
    });

    it("answers 400 for a barber that doesn't exist or works in another branch", async () => {
      const booking = first((b) => b.id === 401);
      const other = db.barbers.find((b) => b.branchId !== booking.branchId)!;

      expect((await failure(repo.reassignBarber(401, 999999))).status).toBe(400);
      expect((await failure(repo.reassignBarber(401, other.id))).status).toBe(400);
    });

    it("answers 409 for an inactive barber, one off that day, or one busy at that time", async () => {
      const booking = first((b) => b.id === 402); // today
      const inactive = freeBarber(booking.branchId, { id: 9002, isActive: false });
      const absent = freeBarber(booking.branchId, { id: 9003 });
      db.barberWorkingHours[absent.id] = defaultWeek().map((d) => ({ ...d, isWorking: false }));
      const busy = freeBarber(booking.branchId, { id: 9004 });
      const other = first((b) => b.id !== booking.id && b.status === BookingStatus.Confirmed);
      other.barberId = busy.id;
      other.startAt = booking.startAt;

      for (const id of [inactive.id, absent.id, busy.id]) {
        const error = await failure(repo.reassignBarber(402, id));
        expect(error.status).toBe(409);
        expect(error.message).toBe(
          "This barber isn’t available at this time. Please choose another barber or time.",
        );
      }
    });

    it("answers 409 when the booking isn't Confirmed, or has ended", async () => {
      const booking = first((b) => b.id === 401);
      const barber = freeBarber(booking.branchId);

      expect((await failure(repo.reassignBarber(404, barber.id))).status).toBe(409); // completed

      first((b) => b.id === 402).startAt = "2026-11-13T10:00:00"; // ended
      const error = await failure(
        repo.reassignBarber(402, freeBarber(first((b) => b.id === 402).branchId, { id: 9005 }).id),
      );
      expect(error.message).toBe("This booking has already ended.");
    });

    it("answers 404 for a booking that doesn't exist", async () => {
      expect((await failure(repo.reassignBarber(999999, db.barbers[0].id))).status).toBe(404);
    });

    it("frees the old barber: their open-booking count drops", async () => {
      const booking = first((b) => b.id === 401);
      const old = booking.barberId;
      const before = db.upcomingBookingsCount(old, NOW);

      await settle(repo.reassignBarber(401, freeBarber(booking.branchId).id));

      expect(db.upcomingBookingsCount(old, NOW)).toBe(before - 1);
    });
  });

  describe("customerId", () => {
    /** The customer of booking 401 also has a completed booking in ANOTHER branch. */
    const withBookingElsewhere = () => {
      const base = first((b) => b.id === 401);
      db.bookings.push({
        ...base,
        id: 9501,
        bookingNumber: "OD-009501",
        branchId: 2,
        status: BookingStatus.Completed,
        startAt: "2026-11-12T10:00:00",
      });
      return base.customerId;
    };

    it("lists only that customer's bookings, across branches, with counters narrowed to them", async () => {
      const customerId = withBookingElsewhere();
      const mine = db.bookings.filter((b) => b.customerId === customerId);

      const res = await settle(repo.getBookings({ pageNumber: 1, pageSize: 100, customerId }));

      expect(mine).toHaveLength(2); // one in each branch
      expect(res.data!.map((b) => b.bookingNumber).sort()).toEqual(
        mine.map((b) => b.bookingNumber).sort(),
      );
      expect(res.meta!.totalCount).toBe(2);
      expect(res.meta!.additionalData).toEqual({
        todayCount: mine.filter((b) => b.startAt.startsWith(TODAY)).length,
      });
    });

    it("leaves other customers out", async () => {
      const customerId = withBookingElsewhere();

      const res = await settle(repo.getBookings({ pageNumber: 1, pageSize: 100, customerId }));

      expect(res.data!.every((b) => b.customer.fullName === "Ahmed Hassan")).toBe(true);
      expect(res.data!.length).toBeLessThan(db.bookings.length);
    });

    it("combines with the other filters", async () => {
      const customerId = withBookingElsewhere();

      const completed = await settle(
        repo.getBookings({
          pageNumber: 1,
          pageSize: 100,
          customerId,
          statuses: [BookingStatus.Completed],
        }),
      );
      const inBranch2 = await settle(
        repo.getBookings({ pageNumber: 1, pageSize: 100, customerId, branchId: 2 }),
      );

      expect(completed.data!.map((b) => b.bookingNumber)).toEqual(["OD-009501"]);
      expect(inBranch2.data!.map((b) => b.bookingNumber)).toEqual(["OD-009501"]);
    });
  });

  describe("time moves on", () => {
    it("never expires a booking by itself: an open Confirmed one stays Confirmed until it ends", async () => {
      vi.setSystemTime(new Date(NOW.getTime() + 60 * 60_000)); // 13:00 — #401 starts 13:30

      const d = (await settle(repo.getBookingById(401))).data!;

      expect(d.status).toBe(BookingStatus.Confirmed);
      expect(d.refund).toBeNull();
    });

    it("completes an open Confirmed booking 2 hours after it ends", async () => {
      vi.setSystemTime(new Date(NOW.getTime() + 3 * 60 * 60_000)); // 15:00 — #403 ended 12:20

      expect((await settle(repo.getBookingById(403))).data!.status).toBe(BookingStatus.Completed);
    });
  });

  describe("points", () => {
    it("details: subtotal, coupon, points and the amount paid (409)", async () => {
      const res = await settle(repo.getBookingById(409));
      const p = res.data!.payment;

      expect(p.couponCode).toBe("SUMMER20");
      expect(p.couponDiscount).toBeGreaterThan(0);
      expect(p.pointsUsed).toBe(400);
      expect(p.pointsDiscount).toBe(40);
      expect(p.totalPrice).toBe(Math.round((p.subtotal - p.couponDiscount - 40) * 100) / 100);
      expect(p.method).toBe(PaymentMethod.Card);
    });

    it("details: a booking paid fully with points has method Points, total 0 and no refund (410)", async () => {
      const p = (await settle(repo.getBookingById(410))).data!;

      expect(p.payment).toMatchObject({ method: PaymentMethod.Points, totalPrice: 0 });
      expect(p.payment.pointsUsed).toBeGreaterThan(0);
      expect(p.refund).toBeNull();
    });

    it("details: a booking without points says 0 used and 0 discount", async () => {
      expect((await settle(repo.getBookingById(402))).data!.payment).toMatchObject({
        pointsUsed: 0,
        pointsDiscount: 0,
      });
    });

    it("the list carries the transferred amount and method Points", async () => {
      const row = (await page()).data!.find((b) => b.id === 410)!;

      expect(row.payment).toEqual({ method: PaymentMethod.Points, totalPrice: 0 });
    });

    it("cancelling a booking paid fully with points leaves no refund to send", async () => {
      await settle(repo.cancelBooking(408, "Customer asked"));

      expect((await settle(repo.getBookingById(408))).data!.refund).toBeNull();
      expect(first((b) => b.id === 408).status).toBe(BookingStatus.Cancelled);
    });
  });

  // Catches a schema that is stricter than the data the app really handles (false warnings).
  it("serves bookings that all match the runtime schemas", async () => {
    const list = await settle(repo.getBookings({ pageNumber: 1, pageSize: 100 }));
    expect(z.safeParse(z.array(BookingListItemSchema), list.data).error?.issues).toBeUndefined();
    expect(list.data!.length).toBeGreaterThan(0);

    for (const booking of db.bookings) {
      const res = await settle(repo.getBookingById(booking.id));
      expect(z.safeParse(BookingDetailsSchema, res.data).error?.issues).toBeUndefined();
    }
  });
});
