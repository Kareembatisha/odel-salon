import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Observable } from "rxjs";

import { bookingTotal, isManualRefundOnly, settleCardRefund } from "@core/mock/mock-bookings";
import { MockBooking, MockDb } from "@core/mock/mock-db";
import { mockFail, mockReply, mockReplyWithMeta } from "@core/mock/mock-responses";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { BookingCardPayment, CardPaymentStatus } from "../../bookings/model/booking.model";
import {
  CardRefundKind,
  FailedCardRefund,
  FailedCardRefundsQuery,
} from "../model/card-refund.model";
import { ICardRefundRepository } from "./card-refund.repository";

/** Largest page the API serves. */
const MAX_PAGE_SIZE = 100;

/**
 * In-memory implementation of {@link ICardRefundRepository}.
 *
 * Works on the same bookings as {@link BookingMockRepository} (the shared {@link MockDb}): a retry
 * or a manual mark-refunded settles the SAME `cardPayment` the booking-details page and the
 * Overview's counter read. `settleCardRefund` is the shared helper both this and the booking mock
 * repository call (cancel / no-show auto-refund there, retry / mark-refunded here).
 */
@Injectable({ providedIn: "root" })
export class CardRefundMockRepository implements ICardRefundRepository {
  private readonly db = inject(MockDb);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);

  getFailedCardRefunds(query: FailedCardRefundsQuery): Observable<ApiResponse<FailedCardRefund[]>> {
    this.db.settleBookings(new Date());

    const matches = this.db.bookings.filter(
      (b): b is MockBooking & { cardPayment: BookingCardPayment } =>
        b.cardPayment?.status === CardPaymentStatus.RefundFailed &&
        (query.branchId === undefined || b.branchId === query.branchId),
    );
    matches.sort((a, b) => (a.cardRefundFailedAt ?? "").localeCompare(b.cardRefundFailedAt ?? ""));

    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize));
    const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    const pageNumber = Math.max(1, query.pageNumber);
    const start = (pageNumber - 1) * pageSize;
    const amount = matches.reduce(
      (sum, b) => sum + (b.cardPayment?.refundAmount ?? bookingTotal(b)),
      0,
    );

    return mockReplyWithMeta(
      matches.slice(start, start + pageSize).map((b) => this.toFailedCardRefundRow(b)),
      {
        currentPage: pageNumber,
        pageSize,
        totalPages,
        totalCount: matches.length,
        hasPreviousPage: pageNumber > 1,
        hasNextPage: pageNumber < totalPages,
        additionalData: { count: matches.length, amount: Math.round(amount * 100) / 100 },
      },
    );
  }

  /** Sends the refund to Paymob again — the mock always succeeds (a manual-only wallet answers 409). */
  retryCardRefund(paymentId: number): Observable<ApiResponse<null>> {
    const booking = this.db.bookings.find((b) => b.cardPayment?.paymentId === paymentId);
    // a wallet that can only be refunded from the Paymob dashboard has no retry
    if (booking && isManualRefundOnly(booking)) {
      return this.fail("BOOKINGS.ERRORS.MANUAL_REFUND_ONLY", 409);
    }
    return this.resolveCardRefund(paymentId);
  }

  /** Records a refund made manually from the Paymob dashboard; does not call Paymob. */
  markCardRefunded(paymentId: number): Observable<ApiResponse<null>> {
    return this.resolveCardRefund(paymentId);
  }

  private resolveCardRefund(paymentId: number): Observable<ApiResponse<null>> {
    const now = new Date();
    this.db.settleBookings(now);

    const booking = this.db.bookings.find((b) => b.cardPayment?.paymentId === paymentId);
    if (!booking?.cardPayment) return this.fail("BOOKINGS.ERRORS.PAYMENT_NOT_FOUND", 404);
    if (booking.cardPayment.status !== CardPaymentStatus.RefundFailed) {
      return this.fail("BOOKINGS.ERRORS.CARD_REFUND_NOT_WAITING", 409);
    }

    settleCardRefund(booking, now);
    return mockReply(null, "The refund was sent to the card");
  }

  private fail(key: string, status: number): Observable<never> {
    return mockFail(this.notify, this.translate.instant(key), status);
  }

  private toFailedCardRefundRow(
    b: MockBooking & { cardPayment: BookingCardPayment },
  ): FailedCardRefund {
    const card = b.cardPayment;
    const customer = this.db.customers.find((c) => c.id === b.customerId);
    const branch = this.db.branches.find((x) => x.id === b.branchId);

    return {
      paymentId: card.paymentId,
      kind: CardRefundKind.BookingRefund,
      bookingId: b.id,
      bookingNumber: b.bookingNumber,
      bookingStatus: b.status,
      canOpenBooking: true,
      branch: { id: b.branchId, nameAr: branch?.nameAr ?? "", nameEn: branch?.nameEn ?? "" },
      customer: { fullName: customer?.fullName ?? "", phoneNumber: customer?.phoneNumber ?? "" },
      paymentMethod: b.paymentMethod,
      manualRefundOnly: isManualRefundOnly(b),
      reference: card.reference,
      transactionId: card.transactionId,
      cardBrand: card.cardBrand,
      cardLast4: card.cardLast4,
      amount: card.refundAmount ?? bookingTotal(b),
      failureMessage: card.failureMessage ?? "",
      paidAt: card.paidAt,
      failedAt: b.cardRefundFailedAt ?? card.paidAt,
    };
  }
}
