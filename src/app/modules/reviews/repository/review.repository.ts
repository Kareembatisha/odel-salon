import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  HideReviewsRequest,
  ReviewListItem,
  ReviewsQuery,
  ShowReviewsRequest,
} from "../model/review.model";

export const REVIEW_REPOSITORY = new InjectionToken<IReviewRepository>("REVIEW_REPOSITORY");

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface IReviewRepository {
  /**
   * GET /reviews — newest first; `meta.additionalData` carries the count of each tab (all /
   * visible / hidden), which follow every filter but the tab.
   */
  getReviews(query: ReviewsQuery): Observable<ApiResponse<ReviewListItem[]>>;

  /**
   * PATCH /reviews/hide — all-or-nothing (404 if any id is unknown). A review that is already
   * hidden keeps its first hidden time, user and note.
   */
  hideReviews(payload: HideReviewsRequest): Observable<ApiResponse<null>>;

  /** PATCH /reviews/show — undoes hide and clears the hidden time, user and note; 404 if any id is unknown. */
  showReviews(payload: ShowReviewsRequest): Observable<ApiResponse<null>>;
}
