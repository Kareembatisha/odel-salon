import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import { FailedCardRefund, FailedCardRefundsQuery } from "../model/card-refund.model";
import { buildFailedCardRefundsParams } from "../utils/card-refund-query";
import { ICardRefundRepository } from "./card-refund.repository";

/**
 * HTTP implementation of {@link ICardRefundRepository}.
 *
 * The card-payment endpoints live under `/bookings` too (`/bookings/card-refunds/failed`,
 * `/bookings/card-payments/{id}/...`). Thin pass-through — no mapping or side effects. Errors
 * (404 / 409) are surfaced by the error interceptor; this class does not catch them.
 */
@Injectable({ providedIn: "root" })
export class CardRefundApiRepository implements ICardRefundRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/bookings`;

  getFailedCardRefunds(
    query: FailedCardRefundsQuery,
  ): Observable<ApiResponse<FailedCardRefund[]>> {
    return this.http.get<ApiResponse<FailedCardRefund[]>>(`${this.url}/card-refunds/failed`, {
      params: buildFailedCardRefundsParams(query),
    });
  }

  retryCardRefund(paymentId: number): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(
      `${this.url}/card-payments/${paymentId}/retry-refund`,
      null,
    );
  }

  markCardRefunded(paymentId: number): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(
      `${this.url}/card-payments/${paymentId}/mark-refunded`,
      null,
    );
  }
}
