import { HttpParams } from "@angular/common/http";

import { ReviewsQuery } from "../model/review.model";

/**
 * Builds GET /reviews query params with the camelCase names from the API contract (tab, branchId,
 * barberId, stars, lowRatingOnly, search, pageNumber, pageSize).
 *
 * `tab` is always sent (`0` = All is a real value). Every filter is optional, so a missing one
 * sends no key; `lowRatingOnly` only goes when it is on.
 */
export function buildReviewsParams(q: ReviewsQuery): HttpParams {
  let params = new HttpParams()
    .set("tab", q.tab)
    .set("pageNumber", q.pageNumber)
    .set("pageSize", q.pageSize);

  if (q.branchId !== undefined) params = params.set("branchId", q.branchId);
  if (q.barberId !== undefined) params = params.set("barberId", q.barberId);
  if (q.stars !== undefined) params = params.set("stars", q.stars);
  if (q.lowRatingOnly) params = params.set("lowRatingOnly", true);
  if (q.search) params = params.set("search", q.search);
  return params;
}
