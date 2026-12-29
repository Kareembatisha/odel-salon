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

import type * as z from "zod/mini";

import type {
  BookingActionsSchema,
  BookingCancellationSchema,
  BookingCardPaymentSchema,
  BookingCustomerSummarySchema,
  BookingDetailsCustomerSchema,
  BookingDetailsItemSchema,
  BookingDetailsPaymentSchema,
  BookingDetailsSchema,
  BookingHomeLocationSchema,
  BookingItemNameSchema,
  BookingListItemSchema,
  BookingListPaymentSchema,
  BookingRefundSchema,
} from "./booking.schema";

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

export type BookingCustomerSummary = z.infer<typeof BookingCustomerSummarySchema>;

/** A service of the booking, named in both languages. */
export type BookingItemName = z.infer<typeof BookingItemNameSchema>;

/**
 * The actual refund of a Cancelled / NoShow booking with money paid (null for every other booking).
 * `Waiting` = not back yet (e.g. a failed card refund).
 * `feeAmount` ("EGP 24 fee") is set for NoShow only.
 */
export type BookingRefund = z.infer<typeof BookingRefundSchema>;

export type BookingListPayment = z.infer<typeof BookingListPaymentSchema>;

/**
 * `payment.card` — the Paymob payment of an online booking (Card or Wallet); null when paid fully
 * with points. For a Wallet: `cardBrand` is the wallet type and `cardLast4` the last 4 digits of
 * the wallet number.
 */
export type BookingCardPayment = z.infer<typeof BookingCardPaymentSchema>;

/** GET /bookings → data[] */
export type BookingListItem = z.infer<typeof BookingListItemSchema>;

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

export type BookingDetailsItem = z.infer<typeof BookingDetailsItemSchema>;

export type BookingDetailsPayment = z.infer<typeof BookingDetailsPaymentSchema>;

export type BookingDetailsCustomer = z.infer<typeof BookingDetailsCustomerSchema>;

/** CancellationReasonEnum — why a CUSTOMER cancelled from the app (may be null). */
export enum CancelReason {
  ChangeOfPlans = 0,
  BookedByMistake = 1,
  WantAnotherTime = 2,
  Other = 3,
}

/** Set for Cancelled bookings only. */
export type BookingCancellation = z.infer<typeof BookingCancellationSchema>;

/** What the admin may do with the booking right now — computed by the server. */
export type BookingActions = z.infer<typeof BookingActionsSchema>;

/** The map pin of a Home booking. */
export type BookingHomeLocation = z.infer<typeof BookingHomeLocationSchema>;

/** GET /bookings/{id} (404 when the booking doesn't exist). */
export type BookingDetails = z.infer<typeof BookingDetailsSchema>;
