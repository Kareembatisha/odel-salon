import { HttpParams } from "@angular/common/http";

import { CouponsQuery } from "../model/coupon.model";

/**
 * Builds GET /coupons query params with the camelCase names from the API contract
 * (pageNumber, pageSize, search, statuses, branchId).
 *
 * `statuses` is a REPEATED key (`statuses=2&statuses=3`) — `0` (Active) is a real value, so
 * nothing here may test truthiness. An empty / missing list means "every status" and sends no
 * key at all. `branchId` is optional: no key = every branch.
 */
export function buildCouponsParams(q: CouponsQuery): HttpParams {
  let params = new HttpParams().set("pageNumber", q.pageNumber).set("pageSize", q.pageSize);
  if (q.search) params = params.set("search", q.search);
  if (q.branchId !== undefined) params = params.set("branchId", q.branchId);
  for (const status of q.statuses ?? []) params = params.append("statuses", status);
  return params;
}
