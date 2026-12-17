/**
 * booking.model.ts — data contracts for the Bookings feature.
 * Mirrors API Contract — Admin Bookings (GET /bookings, GET /bookings/{id},
 * PATCH /bookings/{id}/complete) and its additions: Admin Booking Cancellation (PATCH
 * /bookings/{id}/cancel) and Admin Booking Actions (PATCH /bookings/{id}/no-show, PATCH
 * /bookings/{id}/barber). The payment-review queue and the "Failed card refunds" screen share
 * these enums and building blocks (see `modules/payment-reviews` and `modules/card-refunds`).
 *
 * `startAt` is salon-local (Cairo) time WITHOUT an offset (`yyyy-MM-ddTHH:mm:ss`): never feed it to
 * `new Date()` — use `utils/booking-dates.util.ts`.
 *
 * Note: `shared/utils/status-badge.util.ts` still has an older, unused string-union `BookingStatus`
 * from the first design sketch. The enum below is the API's and is the one to use.
 */

/** `tab` of GET /bookings. 0 is the default. */
export enum BookingTab {
  All = 0,
  /** Today's branch working day. */
  Today = 1,
  /** PendingReview / Confirmed that haven't ended yet. */
  Upcoming = 2,
  /** Everything else. */
  Past = 3,
}

/** BookingStatusEnum. Shown as "Started" instead of Confirmed when `isInProgress` is true. */
export enum BookingStatus {
  /** "Waiting for branch" — payment proof not reviewed yet. */
  PendingReview = 0,
  Confirmed = 1,
  Rejected = 2,
  /** Not reviewed before its start time. */
  Expired = 3,
  Completed = 4,
  /** "Missed" — the customer didn't come. */
  NoShow = 5,
  /** Cancelled — by the customer before the start time, or by the branch (see `cancellation`). */
  Cancelled = 6,
  /**
   * A reject that is not final: the branch asked for a new proof. The slot, coupon and points stay
   * held until `newProofDeadlineAt` (15 minutes); shown as "Upcoming" until then.
   */
  PaymentRejected = 9,
}

/** BookingTypeEnum. */
export enum BookingType {
  Regular = 0,
  Vip = 1,
  Home = 2,
}

/** PaymentMethodEnum. */
export enum PaymentMethod {
  InstaPay = 0,
  MobileWallet = 1,
  /** Paid fully with loyalty points: nothing was transferred (`totalPrice` 0) and there is no proof. */
  Points = 2,
  /** Visa / Mastercard / Meeza via Paymob. Confirmed and refunded automatically — see `payment.card`. */
  Card = 3,
}

/** `payment.card.status` — set only when `payment.method` is Card. */
export enum CardPaymentStatus {
  Paid = 1,
  /** Refunded back to the card. */
  Refunded = 3,
  /** The automatic refund failed; show `failureMessage` and the retry actions. */
  RefundFailed = 4,
}

/** RefundStatusEnum — also the `refundStatus` filter of GET /bookings. */
export enum RefundStatus {
  /** Refund still owed. */
  Waiting = 0,
  /** Marked as refunded. */
  Sent = 1,
}

export interface BookingCustomerSummary {
  fullName: string;
  /** Egyptian mobile, `+201XXXXXXXXX`. */
  phoneNumber: string;
}

/** A service of the booking, named in both languages. */
export interface BookingItemName {
  nameAr: string;
  nameEn: string;
}

/**
 * The actual refund of a Cancelled / Expired / NoShow booking (null for every other booking).
 * `feeAmount` ("EGP 24 fee") is set for NoShow only.
 */
export interface BookingRefund {
  status: RefundStatus;
  amount: number;
  feeAmount: number | null;
}

export interface BookingListPayment {
  method: PaymentMethod;
  /** What the customer TRANSFERRED (after any coupon and points discount). 0 = paid fully with points. */
  totalPrice: number;
}

/** `payment.card` — set only when `payment.method` is Card, otherwise null. */
export interface BookingCardPayment {
  /** What the retry / mark-refunded actions and the failed-refunds list use. */
  paymentId: number;
  /** What to search for in the Paymob dashboard, along with `transactionId`. */
  reference: string;
  transactionId: number;
  cardBrand: string;
  cardLast4: string;
  /** UTC ISO (an audit timestamp, unlike the salon-local `startAt`). */
  paidAt: string;
  status: CardPaymentStatus;
  refundAmount: number;
  /** UTC ISO; null until refunded. */
  refundedAt: string | null;
  /** Set only when `status` is RefundFailed. */
  failureMessage: string | null;
}

/** GET /bookings → data[] */
export interface BookingListItem {
  /** Opens GET /bookings/{id}. */
  id: number;
  /** `OD-000482`. */
  bookingNumber: string;
  /** Salon-local, no offset. */
  startAt: string;
  customer: BookingCustomerSummary;
  items: BookingItemName[];
  barber: { fullName: string };
  type: BookingType;
  status: BookingStatus;
  /** Show "Started" instead of the status when true. */
  isInProgress: boolean;
  payment: BookingListPayment;
  refund: BookingRefund | null;
}

/**
 * `meta.additionalData` of GET /bookings, for the SELECTED BRANCH only — the other filters and the
 * search don't change them.
 */
export interface BookingCounters {
  /** "Today 42". */
  todayCount: number;
  /** "Waiting 3" — refunds still owed. */
  refundWaitingCount: number;
}

/** GET /bookings query. Every filter is optional (defaults: tab All, page 1, size 20, max 100). */
export interface BookingsQuery {
  pageNumber: number;
  pageSize: number;
  tab?: BookingTab;
  branchId?: number;
  barberId?: number;
  type?: BookingType;
  /** Repeated in the query string: `?statuses=1&statuses=4`. */
  statuses?: BookingStatus[];
  /** Inclusive branch working days (`yyyy-MM-dd`); `dateTo` must be >= `dateFrom`. */
  dateFrom?: string;
  dateTo?: string;
  /** 0 (Waiting) is a real filter — omit the field for "all bookings". */
  refundStatus?: RefundStatus;
  /** Repeated in the query string: `?paymentMethods=0&paymentMethods=3`. Empty/omitted = every method. */
  paymentMethods?: PaymentMethod[];
  /** Booking number (`#OD-000482`, `OD-000482` or `482`), customer name or phone. */
  search?: string;
  /**
   * Only this customer's bookings (the "All bookings" link of the customer profile). Also narrows
   * `meta.additionalData` to that customer.
   */
  customerId?: number;
  /** Only the bookings made with this coupon (the coupon details' "View bookings" link). */
  couponId?: number;
}

export interface BookingDetailsItem extends BookingItemName {
  /** Duration at booking time. */
  durationMinutes: number;
  /** Price at booking time. */
  price: number;
}

export interface BookingDetailsPayment extends BookingListPayment {
  /**
   * The services' total, before any discount.
   * `totalPrice` = `subtotal` - `couponDiscount` - `pointsDiscount`.
   */
  subtotal: number;
  /** The code of the coupon the customer used; null when none. */
  couponCode: string | null;
  /** The discount that coupon gave, in EGP (0 when none). */
  couponDiscount: number;
  /** Points the customer used on this booking (0 when none). */
  pointsUsed: number;
  /** The discount those points gave, in EGP (0 when none). */
  pointsDiscount: number;
  /** Set only when `method` is Card, otherwise null. */
  card: BookingCardPayment | null;
  /**
   * The payment screenshot (InstaPay / wallet only); null when the customer sent only sender
   * details, or on Points / Card bookings.
   */
  proofUrl: string | null;
  /** InstaPay / wallet only; null for Points / Card. */
  senderAccount: string | null;
  /** InstaPay / wallet only; null for Points / Card. */
  senderPhone: string | null;
  /** How many times the customer has resent proof after a non-final reject. */
  proofResubmitCount: number;
  /** Salon-local, no offset; set only while `status` is PaymentRejected. */
  newProofDeadlineAt: string | null;
}

export interface BookingDetailsCustomer extends BookingCustomerSummary {
  /** For the "Customer profile" link. */
  id: number;
  /** Completed bookings, across all branches. */
  visitsCount: number;
  /** "Missed" bookings, across all branches. */
  noShowCount: number;
}

/** CancellationReasonEnum — why a CUSTOMER cancelled from the app (may be null). */
export enum CancelReason {
  ChangeOfPlans = 0,
  BookedByMistake = 1,
  WantAnotherTime = 2,
  Other = 3,
}

/** Set for Cancelled bookings only. */
export interface BookingCancellation {
  /** UTC ISO (an audit timestamp, unlike the salon-local `startAt`). */
  cancelledAt: string;
  /** true = staff cancelled it (show `note` and `cancelledByName`); false = the customer did. */
  cancelledByBranch: boolean;
  /** The staff member who cancelled; null when the customer did. */
  cancelledByName: string | null;
  /** Customer cancellations only (may be null). */
  reason: CancelReason | null;
  /** The reason the staff wrote — branch cancellations only. */
  note: string | null;
}

/** What the admin may do with the booking right now — computed by the server. */
export interface BookingActions {
  /**
   * Shows "Start session" (PATCH /bookings/{id}/start): Confirmed, not started yet, from 15 minutes
   * before its time until its end.
   */
  canStart: boolean;
  /** Shows "End session" (Complete Booking): works for a started booking, or once its time has passed. */
  canComplete: boolean;
  /** Shows "Missed" (Mark Booking No-Show): refused (409) once the session was started. */
  canNoShow: boolean;
  /**
   * Shows "Refund sent" (Mark Booking Refunded): a refund is owed (`refund.status` is Waiting).
   * Always false for a Card booking — its refund is automatic (see `canRetryCardRefund` instead).
   */
  canMarkRefunded: boolean;
  /** Shows "Retry refund" on a Card booking whose automatic refund failed. */
  canRetryCardRefund: boolean;
  /** Shows "Refunded from Paymob" on a Card booking whose automatic refund failed. */
  canMarkCardRefunded: boolean;
  /** Shows "Cancel booking": PendingReview / Confirmed and not ended yet. */
  canCancel: boolean;
  /** Shows "Change barber" (PATCH /bookings/{id}/barber): PendingReview / Confirmed, not ended — always equals `canCancel`. */
  canReassign: boolean;
  /**
   * Whether a reject can offer "ask for a new proof" instead of only "reject for good": false when
   * paid fully with points, already resubmitted twice, or the start time has passed.
   */
  canRequestNewProof: boolean;
}

/** The map pin of a Home booking. */
export interface BookingHomeLocation {
  latitude: number;
  longitude: number;
}

/** GET /bookings/{id} (404 when the booking doesn't exist). */
export interface BookingDetails {
  id: number;
  bookingNumber: string;
  status: BookingStatus;
  isInProgress: boolean;
  type: BookingType;
  /** Salon-local, no offset. */
  startAt: string;
  /** Salon-local, no offset: when "Start session" was pressed; `null` = not started. */
  startedAt: string | null;
  /** Sum of the services' durations. */
  durationMinutes: number;
  /** `id` is the barber's id ("Change barber" excludes and sends it); `averageRating` is null until reviews exist. */
  barber: { id: number; fullName: string; averageRating: number | null };
  /** `id` is the chair's id. Null for Home bookings (type 2). */
  chair: { id: number; name: string } | null;
  /** `id` is the branch whose barbers "Change barber" lists. */
  branch: { id: number; nameAr: string; nameEn: string };
  /**
   * Home bookings only. One line built from the customer's saved address — Home/Other
   * "Area · Street · Bldg, Floor, Apt", Hotel "Hotel name · Room" — in the language the CUSTOMER
   * used when booking (not the admin's). Older bookings keep their free-text address.
   */
  homeAddress: string | null;
  /** The customer's notes for the barber ("Ring the bell twice"); null when not Home or no notes. */
  homeAddressNotes: string | null;
  /** The map pin of a Home booking; null when not Home or the customer sent no pin. */
  homeLocation: BookingHomeLocation | null;
  items: BookingDetailsItem[];
  payment: BookingDetailsPayment;
  customer: BookingDetailsCustomer;
  refund: BookingRefund | null;
  /** Cancelled bookings only. */
  cancellation: BookingCancellation | null;
  /** Set for Rejected and PaymentRejected bookings only. */
  rejectionReason: string | null;
  actions: BookingActions;
}
