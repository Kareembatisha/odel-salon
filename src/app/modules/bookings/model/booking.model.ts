/**
 * booking.model.ts — data contracts for the Bookings feature.
 * Mirrors API Contract — Admin Bookings (GET /bookings, GET /bookings/{id},
 * PATCH /bookings/{id}/complete) and its additions: Admin Booking Cancellation (PATCH
 * /bookings/{id}/cancel) and Admin Booking Actions (PATCH /bookings/{id}/no-show, PATCH
 * /bookings/{id}/barber). The "Failed refunds" screen shares these enums and building blocks (see
 * `modules/card-refunds`). Online payments (Card or Wallet, both through Paymob) confirm the booking
 * by themselves, so there is no payment review step.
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
  /** Confirmed bookings that haven't ended yet. */
  Upcoming = 2,
  /** Everything else. */
  Past = 3,
}

/** BookingStatusEnum. Shown as "Started" instead of Confirmed when `isInProgress` is true. */
export enum BookingStatus {
  Confirmed = 1,
  Completed = 4,
  /** "Missed" — the customer didn't come. */
  NoShow = 5,
  /** Cancelled — by the customer before the start time, or by the branch (see `cancellation`). */
  Cancelled = 6,
  /**
   * Never reach GET /bookings: the customer hasn't paid yet / the payment window ran out. They can
   * still appear as the `bookingStatus` of a failed-refund row (a payment that came too late).
   */
  AwaitingPayment = 7,
  PaymentExpired = 8,
}

/** BookingTypeEnum. */
export enum BookingType {
  Regular = 0,
  Vip = 1,
  Home = 2,
}

/** PaymentMethodEnum. */
export enum PaymentMethod {
  /** Visa / Mastercard / Meeza via Paymob — see `payment.card`. */
  Card = 0,
  /** A mobile wallet via Paymob — see `payment.card` (`cardBrand` = the wallet, `cardLast4` = its number). */
  Wallet = 1,
  /** Paid fully with loyalty points: nothing was paid online (`totalPrice` 0) and there is no `payment.card`. */
  Points = 2,
}

/** `payment.card.status` — set for every booking paid online (Card or Wallet). */
export enum CardPaymentStatus {
  Paid = 1,
  /** Refunded back to the card. */
  Refunded = 3,
  /** The automatic refund failed; show `failureMessage` and the retry actions. */
  RefundFailed = 4,
}

/** RefundStatusEnum. */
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
 * The actual refund of a Cancelled / NoShow booking with money paid (null for every other booking).
 * `Waiting` = not back yet (e.g. a failed card refund).
 * `feeAmount` ("EGP 24 fee") is set for NoShow only.
 */
export interface BookingRefund {
  status: RefundStatus;
  amount: number;
  feeAmount: number | null;
}

export interface BookingListPayment {
  method: PaymentMethod;
  /** What the customer PAID (after any coupon and points discount). 0 = paid fully with points. */
  totalPrice: number;
}

/**
 * `payment.card` — the Paymob payment of an online booking (Card or Wallet); null when paid fully
 * with points. For a Wallet: `cardBrand` is the wallet type and `cardLast4` the last 4 digits of
 * the wallet number.
 */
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
  refundAmount: number | null;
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
  /** Repeated in the query string: `?paymentMethods=0&paymentMethods=1`. Empty/omitted = every method. */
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
  /** The Paymob payment (Card or Wallet); null when paid fully with points. */
  card: BookingCardPayment | null;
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
   * Shows "Retry refund" when the automatic refund failed. False for a wallet that can only be
   * refunded from the Paymob dashboard (a server setting): use `canMarkCardRefunded` then.
   */
  canRetryCardRefund: boolean;
  /** Shows "Refunded from Paymob" when the automatic refund failed. */
  canMarkCardRefunded: boolean;
  /** Shows "Cancel booking": Confirmed and not ended yet. */
  canCancel: boolean;
  /** Shows "Change barber" (PATCH /bookings/{id}/barber): Confirmed, not ended — always equals `canCancel`. */
  canReassign: boolean;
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
  actions: BookingActions;
}
