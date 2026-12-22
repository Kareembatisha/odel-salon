import {
  NotificationState,
  NotificationType,
} from "@modules/notifications/model/notification.model";
import { SupportMessageStatus } from "@modules/support/model/support.model";
import type { MockBooking, MockBranch, MockNotification, MockReview } from "./mock-db";
import type { SupportMessage } from "../../modules/support/model/support.model";

const MIN_MS = 60_000;

/**
 * One notification per type (3, 4, 6, 7 and 8), each tied to an existing seed row so clicking it opens
 * something real. `minutesAgo` orders them (newest first, like the real feed); `read` seeds a
 * believable read/unread mix instead of leaving everything unread.
 */
export function buildNotificationSeed(
  bookings: readonly MockBooking[],
  branches: readonly MockBranch[],
  reviews: readonly MockReview[],
  supportMessages: readonly SupportMessage[],
  now: Date = new Date(),
): MockNotification[] {
  const branchName = (
    branchId: number | null,
  ): Pick<MockNotification, "branchNameAr" | "branchNameEn"> => {
    const branch = branchId === null ? undefined : branches.find((b) => b.id === branchId);
    return { branchNameAr: branch?.nameAr ?? null, branchNameEn: branch?.nameEn ?? null };
  };
  const booking = (id: number): MockBooking | undefined => bookings.find((b) => b.id === id);
  // UTC ISO WITHOUT the trailing "Z" — matches the real API's `createdAt` convention exactly.
  const at = (minutesAgo: number): string =>
    new Date(now.getTime() - minutesAgo * MIN_MS).toISOString().replace("Z", "");

  const rows: Array<
    Omit<MockNotification, "branchNameAr" | "branchNameEn"> & { branchId: number | null }
  > = [];

  const newBooking = booking(401);
  if (newBooking) {
    rows.push({
      id: 1,
      type: NotificationType.NewBooking,
      titleAr: "حجز جديد",
      titleEn: "New booking",
      bodyAr: `تم تأكيد الحجز ${newBooking.bookingNumber} فور الدفع.`,
      bodyEn: `Booking ${newBooking.bookingNumber} was confirmed right away by the payment.`,
      branchId: newBooking.branchId,
      bookingId: newBooking.id,
      bookingNumber: newBooking.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Info,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(40),
    });
  }

  const cancelledByCustomer = booking(406);
  if (cancelledByCustomer) {
    rows.push({
      id: 5,
      type: NotificationType.BookingCancelledByCustomer,
      titleAr: "ألغى العميل الحجز",
      titleEn: "Booking cancelled by the customer",
      bodyAr: `ألغى العميل الحجز ${cancelledByCustomer.bookingNumber}. تم إرسال المبلغ المسترد.`,
      bodyEn: `The customer cancelled booking ${cancelledByCustomer.bookingNumber}. The refund was sent.`,
      branchId: cancelledByCustomer.branchId,
      bookingId: cancelledByCustomer.id,
      bookingNumber: cancelledByCustomer.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Resolved,
      resolvedBy: "Mona Samir",
      readByCurrentUser: true,
      createdAt: at(1500),
    });
  }

  const refundFailed = booking(411);
  if (refundFailed?.cardPayment) {
    rows.push({
      id: 7,
      type: NotificationType.CardRefundFailed,
      titleAr: "استرداد يحتاج إجراء",
      titleEn: "Refund needs action",
      bodyAr: `فشل استرداد مبلغ الحجز ${refundFailed.bookingNumber} تلقائياً عبر Paymob.`,
      bodyEn: `The automatic Paymob refund for booking ${refundFailed.bookingNumber} failed.`,
      branchId: refundFailed.branchId,
      bookingId: refundFailed.id,
      bookingNumber: refundFailed.bookingNumber,
      cardPaymentId: refundFailed.cardPayment.paymentId,
      supportMessageId: null,
      state: NotificationState.Open,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(45),
    });
  }

  const lowRatingReview = reviews.find((r) => r.branchRating <= 2 || r.barberRating <= 2);
  const lowRatingBooking = lowRatingReview ? booking(lowRatingReview.bookingId) : undefined;
  if (lowRatingReview && lowRatingBooking) {
    rows.push({
      id: 8,
      type: NotificationType.LowRating,
      titleAr: "تقييم منخفض",
      titleEn: "Low rating",
      bodyAr: `حصل الحجز ${lowRatingBooking.bookingNumber} على تقييم منخفض من العميل.`,
      bodyEn: `Booking ${lowRatingBooking.bookingNumber} received a low rating from the customer.`,
      branchId: lowRatingBooking.branchId,
      bookingId: lowRatingBooking.id,
      bookingNumber: lowRatingBooking.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Open,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(21_000),
    });
  }

  const newSupportMessage = supportMessages.find((m) => m.status === SupportMessageStatus.New);
  if (newSupportMessage) {
    rows.push({
      id: 9,
      type: NotificationType.NewSupportMessage,
      titleAr: "رسالة دعم جديدة",
      titleEn: "New support message",
      bodyAr: `رسالة جديدة من ${newSupportMessage.customerName}.`,
      bodyEn: `New message from ${newSupportMessage.customerName}.`,
      branchId: null,
      bookingId: null,
      bookingNumber: null,
      cardPaymentId: null,
      supportMessageId: newSupportMessage.id,
      state: NotificationState.Open,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(180),
    });
  }

  return rows
    .map((row) => ({ ...row, ...branchName(row.branchId) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
