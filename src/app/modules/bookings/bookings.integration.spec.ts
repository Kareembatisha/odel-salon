import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../assets/i18n/en.json";
import { MockDb } from "@core/mock/mock-db";
import { BarberMockRepository } from "../barbers/repository/barber-mock.repository";
import { BookingStatus } from "./model/booking.model";
import { BookingMockRepository } from "./repository/booking-mock.repository";

// 12:00 in Cairo (UTC+2 in November).
const NOW = new Date("2026-11-13T10:00:00Z");

/**
 * The mock bookings and the barbers' schedule share ONE database: what
 * one screen does must show up on the others.
 */
describe("bookings and barber schedules share one database", () => {
  let bookings: BookingMockRepository;
  let barbers: BarberMockRepository;
  let db: MockDb;

  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }

  const scheduleRow = async (barberId: number) =>
    (await settle(barbers.getScheduleToday(1))).data!.find((r) => r.barberId === barberId)!;
  const detailsOf = async (id: number) => (await settle(bookings.getBookingById(id))).data!;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
    bookings = TestBed.inject(BookingMockRepository);
    barbers = TestBed.inject(BarberMockRepository);
    db = TestBed.inject(MockDb);
  });

  afterEach(() => vi.useRealTimers());

  const upcomingOf = (barberId: number) =>
    db.bookings.filter((b) => b.barberId === barberId && b.status === BookingStatus.Confirmed)
      .length;

  it("today's sheet counts the seeded upcoming bookings of a barber", async () => {
    const first = db.bookings.find((b) => b.id === 401)!.barberId; // 401 + 408 + 409
    const busy = db.bookings.find((b) => b.id === 403)!.barberId; // 402 + 403 (in progress)

    expect((await scheduleRow(first)).upcomingBookingsCount).toBe(3);
    expect((await scheduleRow(busy)).upcomingBookingsCount).toBe(2);
  });

  it("a paid booking is Confirmed from the start — there is no review step", async () => {
    expect((await detailsOf(401)).status).toBe(BookingStatus.Confirmed);
    expect((await detailsOf(408)).status).toBe(BookingStatus.Confirmed); // paid with points
  });

  it("cancelling a booking shows it Cancelled in the list and lowers the barber's upcoming count", async () => {
    const barberId = db.bookings.find((b) => b.id === 401)!.barberId;
    const before = (await scheduleRow(barberId)).upcomingBookingsCount;

    await settle(bookings.cancelBooking(401, "Customer asked"));

    const list = await settle(
      bookings.getBookings({ pageNumber: 1, pageSize: 100, branchId: 1, search: "OD-000401" }),
    );
    expect(list.data![0].status).toBe(BookingStatus.Cancelled);
    expect((await scheduleRow(barberId)).upcomingBookingsCount).toBe(before - 1);
  });

  it("ending the session in progress frees the barber it was keeping", async () => {
    const barberId = db.bookings.find((b) => b.id === 403)!.barberId;
    const before = (await scheduleRow(barberId)).upcomingBookingsCount;

    await settle(bookings.completeBooking(403));

    expect((await scheduleRow(barberId)).upcomingBookingsCount).toBe(before - 1);
  });

  it("leave is refused while the barber still has bookings then, and allowed after", async () => {
    const barberId = db.bookings.find((b) => b.id === 401)!.barberId;
    const open = () =>
      db.bookings.filter((b) => b.barberId === barberId && b.status === BookingStatus.Confirmed);
    const dates = open()
      .map((b) => b.startAt.slice(0, 10))
      .sort();
    const addLeave = () =>
      settle(
        barbers.createTimeOff(barberId, {
          fromDate: dates[0],
          toDate: dates[dates.length - 1],
          startTime: null,
          endTime: null,
          reason: null,
        }),
      );

    await expect(addLeave()).rejects.toMatchObject({ status: 409 });

    for (const b of open()) b.status = BookingStatus.Completed; // as if it was ended
    expect(upcomingOf(barberId)).toBe(0);

    expect((await addLeave()).status).toBe(true);
  });

  it("time passing completes a finished booking everywhere at once", async () => {
    vi.setSystemTime(new Date(NOW.getTime() + 8 * 60 * 60_000)); // long after every open booking ended

    expect((await detailsOf(401)).status).toBe(BookingStatus.Completed);
  });
});
