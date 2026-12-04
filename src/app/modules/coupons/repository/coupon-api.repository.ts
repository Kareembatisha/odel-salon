import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  CouponDetails,
  CouponListItem,
  CouponsQuery,
  CreateCouponPayload,
  DeleteCouponsRequest,
  UpdateCouponPayload,
} from "../model/coupon.model";
import { buildCouponsParams } from "../utils/coupon-query";
import { ICouponRepository } from "./coupon.repository";

/**
 * HTTP implementation of {@link ICouponRepository}.
 *
 * Thin pass-through over the `/coupons` endpoints — no mapping or side effects. Query translation
 * lives in `utils/` so it can be unit-tested without `HttpClient`. Errors (400 per field / 403 /
 * 404 / 409) are surfaced by the error interceptor; this class does not catch them.
 */
@Injectable({ providedIn: "root" })
export class CouponApiRepository implements ICouponRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/coupons`;

  getCoupons(query: CouponsQuery): Observable<ApiResponse<CouponListItem[]>> {
    return this.http.get<ApiResponse<CouponListItem[]>>(this.url, {
      params: buildCouponsParams(query),
    });
  }

  getCouponById(id: number): Observable<ApiResponse<CouponDetails>> {
    return this.http.get<ApiResponse<CouponDetails>>(`${this.url}/${id}`);
  }

  createCoupon(payload: CreateCouponPayload): Observable<ApiResponse<number>> {
    return this.http.post<ApiResponse<number>>(this.url, payload);
  }

  updateCoupon(id: number, payload: UpdateCouponPayload): Observable<ApiResponse<null>> {
    return this.http.put<ApiResponse<null>>(`${this.url}/${id}`, payload);
  }

  toggleCouponStatus(id: number): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.url}/${id}/toggle-status`, null);
  }

  /** `HttpClient.delete` has no body argument, so the JSON goes through `options.body`. */
  deleteCoupons(payload: DeleteCouponsRequest): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(this.url, { body: payload });
  }
}
