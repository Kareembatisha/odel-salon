import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  DismissReviewReportsRequest,
  HideReviewsRequest,
  ReviewListItem,
  ReviewsQuery,
  ShowReviewsRequest,
} from "../model/review.model";
import { buildReviewsParams } from "../utils/review-query";
import { IReviewRepository } from "./review.repository";

/**
 * HTTP implementation of {@link IReviewRepository}.
 *
 * Thin pass-through over the `/reviews` endpoints — no mapping or side effects. Query translation
 * lives in `utils/` so it can be unit-tested without `HttpClient`. Errors (400 / 403 / 404) are
 * surfaced by the error interceptor; this class does not catch them.
 */
@Injectable({ providedIn: "root" })
export class ReviewApiRepository implements IReviewRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/reviews`;

  getReviews(query: ReviewsQuery): Observable<ApiResponse<ReviewListItem[]>> {
    return this.http.get<ApiResponse<ReviewListItem[]>>(this.url, {
      params: buildReviewsParams(query),
    });
  }

  hideReviews(payload: HideReviewsRequest): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.url}/hide`, payload);
  }

  showReviews(payload: ShowReviewsRequest): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.url}/show`, payload);
  }

  dismissReports(payload: DismissReviewReportsRequest): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.url}/reports/dismiss`, payload);
  }
}
