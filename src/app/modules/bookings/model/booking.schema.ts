/**
 * booking.schema.ts
 *
 * Runtime shape of the two booking reads (GET /bookings, GET /bookings/{id}). The matching types
 * in `booking.model.ts` are derived from these, so the shape is written once.
 */
import * as z from "zod/mini";

import {
  BookingStatus,
  BookingType,
  CancelReason,
  CardPaymentStatus,
  PaymentMethod,
  RefundStatus,
} from "./booking.model";

export const BookingCustomerSummarySchema = z.object({
  fullName: z.string(),
  /** Egyptian mobile, `+201XXXXXXXXX`. */
  phoneNumber: z.string(),
});

/** A service of the booking, named in both languages. */
export const BookingItemNameSchema = z.object({
  nameAr: z.string(),
  nameEn: z.string(),
});

export const BookingRefundSchema = z.object({
  status: z.enum(RefundStatus),
  amount: z.number(),
  /** Set for NoShow only. */
  feeAmount: z.nullable(z.number()),
});

export const BookingListPaymentSchema = z.object({
  method: z.enum(PaymentMethod),
  /** What the customer PAID (after any coupon and points discount). 0 = paid fully with points. */
  totalPrice: z.number(),
});

export const BookingCardPaymentSchema = z.object({
  /** What the retry / mark-refunded actions and the failed-refunds list use. */
  paymentId: z.number(),
  /** What to search for in the Paymob dashboard, along with `transactionId`. */
  reference: z.string(),
  transactionId: z.number(),
  cardBrand: z.string(),
  cardLast4: z.string(),
  /** UTC ISO (an audit timestamp, unlike the salon-local `startAt`). */
  paidAt: z.string(),
  status: z.enum(CardPaymentStatus),
  refundAmount: z.nullable(z.number()),
  /** UTC ISO; null until refunded. */
  refundedAt: z.nullable(z.string()),
  /** Set only when `status` is RefundFailed. */
  failureMessage: z.nullable(z.string()),
});

export const BookingListItemSchema = z.object({
  /** Opens GET /bookings/{id}. */
  id: z.number(),
  /** `OD-000482`. */
  bookingNumber: z.string(),
  /** Salon-local, no offset. */
  startAt: z.string(),
  customer: BookingCustomerSummarySchema,
  items: z.array(BookingItemNameSchema),
  barber: z.object({ fullName: z.string() }),
  type: z.enum(BookingType),
  status: z.enum(BookingStatus),
  /** Show "Started" instead of the status when true. */
  isInProgress: z.boolean(),
  payment: BookingListPaymentSchema,
  refund: z.nullable(BookingRefundSchema),
});

export const BookingDetailsItemSchema = z.extend(BookingItemNameSchema, {
  /** Duration at booking time. */
  durationMinutes: z.number(),
  /** Price at booking time. */
  price: z.number(),
});

export const BookingDetailsPaymentSchema = z.extend(BookingListPaymentSchema, {
  /**
   * The services' total, before any discount.
   * `totalPrice` = `subtotal` - `couponDiscount` - `pointsDiscount`.
   */
  subtotal: z.number(),
  /** The code of the coupon the customer used; null when none. */
  couponCode: z.nullable(z.string()),
  /** The discount that coupon gave, in EGP (0 when none). */
  couponDiscount: z.number(),
  /** Points the customer used on this booking (0 when none). */
  pointsUsed: z.number(),
  /** The discount those points gave, in EGP (0 when none). */
  pointsDiscount: z.number(),
  /** The Paymob payment (Card or Wallet); null when paid fully with points. */
  card: z.nullable(BookingCardPaymentSchema),
});

export const BookingDetailsCustomerSchema = z.extend(BookingCustomerSummarySchema, {
  /** For the "Customer profile" link. */
  id: z.number(),
  /** Completed bookings, across all branches. */
  visitsCount: z.number(),
  /** "Missed" bookings, across all branches. */
  noShowCount: z.number(),
});

export const BookingCancellationSchema = z.object({
  /** UTC ISO (an audit timestamp, unlike the salon-local `startAt`). */
  cancelledAt: z.string(),
  /** true = staff cancelled it (show `note` and `cancelledByName`); false = the customer did. */
  cancelledByBranch: z.boolean(),
  /** The staff member who cancelled; null when the customer did. */
  cancelledByName: z.nullable(z.string()),
  /** Customer cancellations only (may be null). */
  reason: z.nullable(z.enum(CancelReason)),
  /** The reason the staff wrote — branch cancellations only. */
  note: z.nullable(z.string()),
});

export const BookingActionsSchema = z.object({
  /**
   * Shows "Start session" (PATCH /bookings/{id}/start): Confirmed, not started yet, from 15 minutes
   * before its time until its end.
   */
  canStart: z.boolean(),
  /** Shows "End session" (Complete Booking): works for a started booking, or once its time has passed. */
  canComplete: z.boolean(),
  /** Shows "Missed" (Mark Booking No-Show): refused (409) once the session was started. */
  canNoShow: z.boolean(),
  /**
   * Shows "Retry refund" when the automatic refund failed. False for a wallet that can only be
   * refunded from the Paymob dashboard (a server setting): use `canMarkCardRefunded` then.
   */
  canRetryCardRefund: z.boolean(),
  /** Shows "Refunded from Paymob" when the automatic refund failed. */
  canMarkCardRefunded: z.boolean(),
  /** Shows "Cancel booking": Confirmed and not ended yet. */
  canCancel: z.boolean(),
  /** Shows "Change barber" (PATCH /bookings/{id}/barber): Confirmed, not ended — always equals `canCancel`. */
  canReassign: z.boolean(),
});

/** The map pin of a Home booking. */
export const BookingHomeLocationSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
});

export const BookingDetailsSchema = z.object({
  id: z.number(),
  bookingNumber: z.string(),
  status: z.enum(BookingStatus),
  isInProgress: z.boolean(),
  type: z.enum(BookingType),
  /** Salon-local, no offset. */
  startAt: z.string(),
  /** Salon-local, no offset: when "Start session" was pressed; `null` = not started. */
  startedAt: z.nullable(z.string()),
  /** Sum of the services' durations. */
  durationMinutes: z.number(),
  /** `id` is the barber's id ("Change barber" excludes and sends it); `averageRating` is null until reviews exist. */
  barber: z.object({ id: z.number(), fullName: z.string(), averageRating: z.nullable(z.number()) }),
  /** `id` is the chair's id. Null for Home bookings (type 2). */
  chair: z.nullable(z.object({ id: z.number(), name: z.string() })),
  /** `id` is the branch whose barbers "Change barber" lists. */
  branch: z.object({ id: z.number(), nameAr: z.string(), nameEn: z.string() }),
  /**
   * Home bookings only. One line built from the customer's saved address — Home/Other
   * "Area · Street · Bldg, Floor, Apt", Hotel "Hotel name · Room" — in the language the CUSTOMER
   * used when booking (not the admin's). Older bookings keep their free-text address.
   */
  homeAddress: z.nullable(z.string()),
  /** The customer's notes for the barber ("Ring the bell twice"); null when not Home or no notes. */
  homeAddressNotes: z.nullable(z.string()),
  /** The map pin of a Home booking; null when not Home or the customer sent no pin. */
  homeLocation: z.nullable(BookingHomeLocationSchema),
  items: z.array(BookingDetailsItemSchema),
  payment: BookingDetailsPaymentSchema,
  customer: BookingDetailsCustomerSchema,
  refund: z.nullable(BookingRefundSchema),
  /** Cancelled bookings only. */
  cancellation: z.nullable(BookingCancellationSchema),
  actions: BookingActionsSchema,
});
