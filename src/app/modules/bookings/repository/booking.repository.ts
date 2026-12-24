import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import { BookingDetails, BookingListItem, BookingsQuery } from "../model/booking.model";

export const BOOKING_REPOSITORY = new InjectionToken<IBookingRepository>("BOOKING_REPOSITORY");

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface IBookingRepository {
  /**
   * GET /bookings — a page of bookings. `meta.additionalData` carries the "Today" and "Waiting"
   * counters of the selected branch (see `readBookingCounters`).
   */
  getBookings(query: BookingsQuery): Observable<ApiResponse<BookingListItem[]>>;

  /** GET /bookings/{id} — 404 when the booking doesn't exist. */
  getBookingById(id: number): Observable<ApiResponse<BookingDetails>>;

  /**
   * PATCH /bookings/{id}/complete (no body) — Confirmed → Completed ("End session"). 409 before the
   * start time ("This booking hasn't started yet") or when it isn't Confirmed; 404 if missing.
   */
  completeBooking(id: number): Observable<ApiResponse<null>>;

  /**
   * PATCH /bookings/{id}/start (no body) — "Start session": the customer is in the chair (or the
   * barber reached the home). The booking stays Confirmed and shows as "In session" on the Overview.
   * Allowed for a Confirmed booking from 15 minutes before its time until its end. 409 (not
   * Confirmed, already started, too early, already ended); 404.
   */
  startBooking(id: number): Observable<ApiResponse<null>>;

  /**
   * PATCH /bookings/{id}/cancel `{ reason }` — the BRANCH cancels a Confirmed booking until it ends
   * (an in-progress one too). The reason is required (max 500) and the customer sees it. The booking
   * becomes Cancelled and the paid money is refunded automatically. 400 `Reason`; 404; 409 (status,
   * or "already ended").
   */
  cancelBooking(id: number, reason: string): Observable<ApiResponse<null>>;

  /**
   * PATCH /bookings/{id}/no-show (no body) — Confirmed → NoShow, only after the start time. The price
   * minus the no-show fee is refunded automatically. 404; 409 (status, or "hasn't started yet").
   */
  markNoShow(id: number): Observable<ApiResponse<null>>;

  /**
   * PATCH /bookings/{id}/barber `{ barberId }` — moves a Confirmed booking that
   * hasn't ended to another barber at the same time (chair, time and price stay). 400 `BarberId`
   * (unknown barber / another branch); 404; 409 (status, ended, or the barber isn't available).
   * Sending the current barber answers 200 without changes.
   */
  reassignBarber(id: number, barberId: number): Observable<ApiResponse<null>>;
}
