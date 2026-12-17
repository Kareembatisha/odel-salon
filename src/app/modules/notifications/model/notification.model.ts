/**
 * notification.model.ts — data contracts for the Admin Dashboard notification center.
 * Mirrors API Contract — Notifications (GET /notifications, GET /notifications/unread-count,
 * PATCH /notifications/read) and the SignalR hub `/hubs/notifications` (`NotificationCreated`).
 */

/**
 * The 9 kinds of notification the server sends, each gated behind a permission and each with its
 * own navigation target once clicked:
 *
 * | type | name                     | permission          | opens                              |
 * |------|--------------------------|----------------------|-------------------------------------|
 * | 0    | PaymentReviewNeeded      | Booking.Review       | the booking (`bookingId`)            |
 * | 1    | NewPaymentProof          | Booking.Review       | the booking (`bookingId`)            |
 * | 2    | PaymentReviewLate        | Booking.Review       | the booking (`bookingId`)            |
 * | 3    | CardBookingConfirmed     | Booking.View         | the booking (`bookingId`)            |
 * | 4    | BookingCancelledByCustomer | Booking.View       | the booking (`bookingId`)            |
 * | 5    | BookingExpiredUnreviewed | Booking.Manage       | the booking (`bookingId`)            |
 * | 6    | CardRefundFailed         | Booking.Manage       | the booking (`cardPaymentId` is what the
 * |      |                          |                      | retry-refund / mark-refunded actions on it use) |
 * | 7    | LowRating                | Review.View          | the booking, or the Reviews page when there's no `bookingId` |
 * | 8    | NewSupportMessage        | SupportMessage.View  | the Support inbox (`supportMessageId`) |
 */
export enum NotificationType {
  PaymentReviewNeeded = 0,
  NewPaymentProof = 1,
  PaymentReviewLate = 2,
  CardBookingConfirmed = 3,
  BookingCancelledByCustomer = 4,
  BookingExpiredUnreviewed = 5,
  CardRefundFailed = 6,
  LowRating = 7,
  NewSupportMessage = 8,
}

/**
 * Same meaning for every user: 0 Info (nothing to do), 1 Open (somebody still has to act),
 * 2 Resolved (done — dim it with a checkmark). Unrelated to `isRead`, which is per signed-in user.
 */
export enum NotificationState {
  Info = 0,
  Open = 1,
  Resolved = 2,
}

/** GET /notifications → data[]. `title`/`body` are already localized server-side. Newest first. */
export interface NotificationItem {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  /** Null for support messages: they show for every branch. */
  branchId: number | null;
  branchNameAr: string | null;
  branchNameEn: string | null;
  bookingId: number | null;
  bookingNumber: string | null;
  /** Set only for `CardRefundFailed`; what the retry-refund / mark-refunded actions use. */
  cardPaymentId: number | null;
  supportMessageId: number | null;
  state: NotificationState;
  /** Staff member who resolved it, or null while it isn't. */
  resolvedBy: string | null;
  /** For the current signed-in user only; always true once `state` is Resolved. */
  isRead: boolean;
  /** UTC, no trailing "Z" — append it before parsing. */
  createdAt: string;
}

/** GET /notifications query (defaults: page 1, size 20, max 100; omit `branchId` for all branches). */
export interface NotificationsQuery {
  branchId?: number;
  unreadOnly?: boolean;
  pageNumber: number;
  pageSize: number;
}

/** `meta.additionalData` of GET /notifications and the body of GET /notifications/unread-count. */
export interface NotificationCounters {
  unreadCount: number;
}

/**
 * PATCH /notifications/read body. `ids` marks specific notifications read for the current user
 * (404 if any id doesn't exist or isn't visible to the user's permissions). Omitting `ids` means
 * "mark all as read" — in `branchId` if given, every branch otherwise; `ids` wins if both are sent.
 * Marking an already-read one again is a harmless 200. Never resolves/settles anything.
 */
export interface MarkNotificationsReadRequest {
  ids?: number[];
  branchId?: number | null;
}

/**
 * SignalR `NotificationCreated` push payload (not an HTTP response — pushed server → client on
 * `/hubs/notifications`, only for the currently selected branch and only for types the user's
 * permissions allow; support messages arrive regardless of branch selection). Unlike the REST list,
 * this carries BOTH language variants — the client localizes it itself.
 */
export interface NotificationCreatedEvent {
  id: number;
  type: NotificationType;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  branchId: number | null;
  branchNameAr: string | null;
  branchNameEn: string | null;
  bookingId: number | null;
  bookingNumber: string | null;
  cardPaymentId: number | null;
  supportMessageId: number | null;
  createdAt: string;
}
