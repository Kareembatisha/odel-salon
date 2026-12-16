import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import { FailedCardRefund, FailedCardRefundsQuery } from "../model/card-refund.model";

export const CARD_REFUND_REPOSITORY = new InjectionToken<ICardRefundRepository>(
  "CARD_REFUND_REPOSITORY",
);

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface ICardRefundRepository {
  /**
   * GET /bookings/card-refunds/failed — card refunds that failed and still need a staff member,
   * oldest first. `meta.additionalData` carries the count and total EGP still owed.
   */
  getFailedCardRefunds(query: FailedCardRefundsQuery): Observable<ApiResponse<FailedCardRefund[]>>;

  /**
   * PATCH /bookings/card-payments/{paymentId}/retry-refund (no body) — sends the refund to Paymob
   * again. 409 "Paymob couldn't refund this payment..." (stays in the failed list); 409 "This
   * payment isn't waiting for a refund" (already settled); 404.
   */
  retryCardRefund(paymentId: number): Observable<ApiResponse<null>>;

  /**
   * PATCH /bookings/card-payments/{paymentId}/mark-refunded (no body) — records a refund made
   * manually from the Paymob dashboard; does NOT call Paymob. 409 "This payment isn't waiting for a
   * refund"; 404.
   */
  markCardRefunded(paymentId: number): Observable<ApiResponse<null>>;
}
