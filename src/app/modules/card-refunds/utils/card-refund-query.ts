import { HttpParams } from "@angular/common/http";

import { FailedCardRefundsQuery } from "../model/card-refund.model";

/** Builds GET /bookings/card-refunds/failed query params (branchId, pageNumber, pageSize). */
export function buildFailedCardRefundsParams(q: FailedCardRefundsQuery): HttpParams {
  let params = new HttpParams().set("pageNumber", q.pageNumber).set("pageSize", q.pageSize);
  if (q.branchId !== undefined) params = params.set("branchId", q.branchId);
  return params;
}
