/**
 * card-refund.model.ts — data contracts for the "Failed refunds" screen (card AND wallet payments).
 * Mirrors API Contract — Card Payment (GET /bookings/card-refunds/failed,
 * PATCH /bookings/card-payments/{id}/retry-refund, PATCH /bookings/card-payments/{id}/mark-refunded).
 *
 * `bookingStatus` and `customer` are the booking building blocks (`modules/bookings`); `paidAt` /
 * `failedAt` are UTC ISO (audit timestamps), unlike the salon-local `startAt` used elsewhere.
 */
import {
  BookingCustomerSummary,
  BookingStatus,
  PaymentMethod,
} from "../../bookings/model/booking.model";

/** `kind` of a row of GET /bookings/card-refunds/failed. */
export enum CardRefundKind {
  /** A cancelled / no-show booking paid online (card or wallet). */
  BookingRefund = 0,
  /** A payment the booking couldn't take (late, paid twice, wrong amount) — refunded in full. */
  ExtraPayment = 1,
}

/** GET /bookings/card-refunds/failed → data[]. */
export interface FailedCardRefund {
  /** What the retry / mark-refunded actions use. */
  paymentId: number;
  kind: CardRefundKind;
  bookingId: number;
  bookingNumber: string;
  /** Can be AwaitingPayment / PaymentExpired (a payment that came too late): keep those known. */
  bookingStatus: BookingStatus;
  /** False when the booking was never paid (e.g. PaymentExpired): show the row without a link. */
  canOpenBooking: boolean;
  branch: { id: number; nameAr: string; nameEn: string };
  customer: BookingCustomerSummary;
  /** Card or Wallet. */
  paymentMethod: PaymentMethod;
  /**
   * True when the refund can only be done from the Paymob dashboard (a wallet, by a server
   * setting): hide "Retry refund"; staff refund it there (search by `reference` / `transactionId`)
   * and then press "Refunded from Paymob".
   */
  manualRefundOnly: boolean;
  reference: string;
  transactionId: number;
  /** For a wallet: the wallet type, as the server sends it. */
  cardBrand: string;
  cardLast4: string;
  amount: number;
  failureMessage: string;
  /** UTC ISO. */
  paidAt: string;
  /** UTC ISO. */
  failedAt: string;
}

/** GET /bookings/card-refunds/failed query (defaults: page 1, size 20). */
export interface FailedCardRefundsQuery {
  /** Undefined = every branch. */
  branchId?: number;
  pageNumber: number;
  pageSize: number;
}

/** `meta.additionalData` of GET /bookings/card-refunds/failed. */
export interface FailedCardRefundsCounters {
  count: number;
  /** EGP still owed. */
  amount: number;
}
