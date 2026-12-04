import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  CouponDetails,
  CouponListItem,
  CouponsQuery,
  CreateCouponPayload,
  DeleteCouponsRequest,
  UpdateCouponPayload,
} from "../model/coupon.model";

export const COUPON_REPOSITORY = new InjectionToken<ICouponRepository>("COUPON_REPOSITORY");

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface ICouponRepository {
  /**
   * GET /coupons — newest start date first; `meta.additionalData` carries the tab counts
   * (all / active / scheduled / ended / stopped), which follow `branchId` and ignore the rest.
   */
  getCoupons(query: CouponsQuery): Observable<ApiResponse<CouponListItem[]>>;

  /** GET /coupons/{id} — adds the branches, `remainingCount`, `totalDiscount` and the dates; 404 when missing. */
  getCouponById(id: number): Observable<ApiResponse<CouponDetails>>;

  /** POST /coupons (JSON) → data = the new coupon id. */
  createCoupon(payload: CreateCouponPayload): Observable<ApiResponse<number>>;

  /** PUT /coupons/{id} (JSON) — same body and rules as create; the stopped state isn't changed here. */
  updateCoupon(id: number, payload: UpdateCouponPayload): Observable<ApiResponse<null>>;

  /** PATCH /coupons/{id}/toggle-status — stops a coupon, resumes a stopped one (no body). */
  toggleCouponStatus(id: number): Observable<ApiResponse<null>>;

  /** DELETE /coupons — bulk, all-or-nothing, body `{ ids }`; 409 for a coupon that was used. */
  deleteCoupons(payload: DeleteCouponsRequest): Observable<ApiResponse<null>>;
}
