import { NotificationType } from "../model/notification.model";

/** The fields of a notification that decide where it navigates to. */
export interface NotificationTargetContext {
  bookingId: number | null;
  supportMessageId: number | null;
}

/**
 * Where clicking a notification should go — shared by the in-app dropdown and the OS (Web
 * Notification) toast, so both surfaces agree on exactly one destination per type. Returns `null`
 * when there's nothing to navigate to (shouldn't happen for a well-formed notification, but a
 * missing id is handled gracefully rather than throwing).
 */
export function notificationTargetRoute(
  type: NotificationType,
  ctx: NotificationTargetContext,
): string | null {
  switch (type) {
    case NotificationType.NewSupportMessage:
      return ctx.supportMessageId !== null ? "/main/support/messages" : null;

    case NotificationType.LowRating:
      return ctx.bookingId !== null ? `/main/bookings/${ctx.bookingId}` : "/main/reviews";

    case NotificationType.PaymentReviewNeeded:
    case NotificationType.NewPaymentProof:
    case NotificationType.PaymentReviewLate:
    case NotificationType.CardBookingConfirmed:
    case NotificationType.BookingCancelledByCustomer:
    case NotificationType.BookingExpiredUnreviewed:
    case NotificationType.CardRefundFailed:
    default:
      return ctx.bookingId !== null ? `/main/bookings/${ctx.bookingId}` : null;
  }
}
