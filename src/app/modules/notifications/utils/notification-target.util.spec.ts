import { describe, expect, it } from "vitest";

import { NotificationType } from "../model/notification.model";
import { notificationTargetRoute } from "./notification-target.util";

describe("notificationTargetRoute", () => {
  it("opens the booking for every booking-centered type", () => {
    const types = [
      NotificationType.PaymentReviewNeeded,
      NotificationType.NewPaymentProof,
      NotificationType.PaymentReviewLate,
      NotificationType.CardBookingConfirmed,
      NotificationType.BookingCancelledByCustomer,
      NotificationType.BookingExpiredUnreviewed,
      NotificationType.CardRefundFailed,
    ];
    for (const type of types) {
      expect(notificationTargetRoute(type, { bookingId: 416, supportMessageId: null })).toBe(
        "/main/bookings/416",
      );
    }
  });

  it("opens the booking for a low rating when one is linked", () => {
    expect(notificationTargetRoute(NotificationType.LowRating, { bookingId: 409, supportMessageId: null })).toBe(
      "/main/bookings/409",
    );
  });

  it("falls back to the Reviews page for a low rating with no booking", () => {
    expect(notificationTargetRoute(NotificationType.LowRating, { bookingId: null, supportMessageId: null })).toBe(
      "/main/reviews",
    );
  });

  it("opens the Support inbox for a new support message", () => {
    expect(
      notificationTargetRoute(NotificationType.NewSupportMessage, { bookingId: null, supportMessageId: 11 }),
    ).toBe("/main/support/messages");
  });

  it("returns null when a booking-centered type has no bookingId", () => {
    expect(
      notificationTargetRoute(NotificationType.PaymentReviewNeeded, { bookingId: null, supportMessageId: null }),
    ).toBeNull();
  });
});
