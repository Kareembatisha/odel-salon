import { NotificationState, NotificationType } from "@modules/notifications/model/notification.model";
import { SupportMessageStatus } from "@modules/support/model/support.model";
import type { MockBooking, MockBranch, MockNotification, MockReview } from "./mock-db";
import type { SupportMessage } from "../../modules/support/model/support.model";

const MIN_MS = 60_000;

/**
 * One notification per type (0-8), each tied to an existing seed row so clicking it opens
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
  const branchName = (branchId: number | null): Pick<MockNotification, "branchNameAr" | "branchNameEn"> => {
    const branch = branchId === null ? undefined : branches.find((b) => b.id === branchId);
    return { branchNameAr: branch?.nameAr ?? null, branchNameEn: branch?.nameEn ?? null };
  };
  const booking = (id: number): MockBooking | undefined => bookings.find((b) => b.id === id);
  // UTC ISO WITHOUT the trailing "Z" — matches the real API's `createdAt` convention exactly.
  const at = (minutesAgo: number): string =>
    new Date(now.getTime() - minutesAgo * MIN_MS).toISOString().replace("Z", "");

  const rows: Array<Omit<MockNotification, "branchNameAr" | "branchNameEn"> & { branchId: number | null }> = [];

  const reviewNeeded = booking(401);
  if (reviewNeeded) {
    rows.push({
      id: 1,
      type: NotificationType.PaymentReviewNeeded,
      titleAr: "حجز جديد بانتظار مراجعة الدفع",
      titleEn: "New booking awaiting payment review",
      bodyAr: `الحجز ${reviewNeeded.bookingNumber} بانتظار مراجعة إثبات الدفع.`,
      bodyEn: `Booking ${reviewNeeded.bookingNumber} is awaiting payment proof review.`,
      branchId: reviewNeeded.branchId,
      bookingId: reviewNeeded.id,
      bookingNumber: reviewNeeded.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Open,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(40),
    });

    rows.push({
      id: 3,
      type: NotificationType.PaymentReviewLate,
      titleAr: "مراجعة الدفع متأخرة",
      titleEn: "Payment review is late",
      bodyAr: `الحجز ${reviewNeeded.bookingNumber} تجاوز وقت المراجعة المستهدف.`,
      bodyEn: `Booking ${reviewNeeded.bookingNumber} is past the review-time target.`,
      branchId: reviewNeeded.branchId,
      bookingId: reviewNeeded.id,
      bookingNumber: reviewNeeded.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Open,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(9),
    });
  }

  const newProof = booking(416);
  if (newProof) {
    rows.push({
      id: 2,
      type: NotificationType.NewPaymentProof,
      titleAr: "إثبات دفع جديد",
      titleEn: "New payment proof",
      bodyAr: `أرسل العميل إثبات دفع جديد للحجز ${newProof.bookingNumber} بعد الرفض.`,
      bodyEn: `The customer sent a new proof for booking ${newProof.bookingNumber} after a rejection.`,
      branchId: newProof.branchId,
      bookingId: newProof.id,
      bookingNumber: newProof.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Open,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(6),
    });
  }

  const cardConfirmed = booking(413);
  if (cardConfirmed) {
    rows.push({
      id: 4,
      type: NotificationType.CardBookingConfirmed,
      titleAr: "حجز جديد بالبطاقة",
      titleEn: "New card booking confirmed",
      bodyAr: `تم تأكيد الحجز ${cardConfirmed.bookingNumber} فور الدفع بالبطاقة.`,
      bodyEn: `Booking ${cardConfirmed.bookingNumber} was confirmed right away by card payment.`,
      branchId: cardConfirmed.branchId,
      bookingId: cardConfirmed.id,
      bookingNumber: cardConfirmed.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Info,
      resolvedBy: null,
      readByCurrentUser: true,
      createdAt: at(180),
    });
  }

  const cancelledByCustomer = booking(408);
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

  const expiredUnreviewed = booking(405);
  if (expiredUnreviewed) {
    rows.push({
      id: 6,
      type: NotificationType.BookingExpiredUnreviewed,
      titleAr: "انتهى الحجز بدون مراجعة",
      titleEn: "Booking expired unreviewed",
      bodyAr: `لم تتم مراجعة الحجز ${expiredUnreviewed.bookingNumber} قبل موعده. يجب إعادة المبلغ.`,
      bodyEn: `Booking ${expiredUnreviewed.bookingNumber} wasn't reviewed before its start time. The refund must be sent back.`,
      branchId: expiredUnreviewed.branchId,
      bookingId: expiredUnreviewed.id,
      bookingNumber: expiredUnreviewed.bookingNumber,
      cardPaymentId: null,
      supportMessageId: null,
      state: NotificationState.Open,
      resolvedBy: null,
      readByCurrentUser: false,
      createdAt: at(620),
    });
  }

  const refundFailed = booking(414);
  if (refundFailed?.cardPayment) {
    rows.push({
      id: 7,
      type: NotificationType.CardRefundFailed,
      titleAr: "فشل استرداد مبلغ البطاقة",
      titleEn: "Card refund failed",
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
