import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  DismissReviewReportsRequest,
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
   * visible / hidden / reported), which follow every filter but the tab.
   */
  getReviews(query: ReviewsQuery): Observable<ApiResponse<ReviewListItem[]>>;

  /**
   * PATCH /reviews/hide — all-or-nothing (404 if any id is unknown). A review that is already
   * hidden keeps its first hidden time, user and note. Closes the open reports.
   */
  hideReviews(payload: HideReviewsRequest): Observable<ApiResponse<null>>;

  /**
   * PATCH /reviews/show — undoes hide and clears the hidden time, user and note, and closes the
   * open reports of a review it brings back; 404 if any id is unknown.
   */
  showReviews(payload: ShowReviewsRequest): Observable<ApiResponse<null>>;

  /**
   * PATCH /reviews/reports/dismiss — the reviews stay published and their open reports are closed;
   * all-or-nothing (404 if any id is unknown).
   */
  dismissReports(payload: DismissReviewReportsRequest): Observable<ApiResponse<null>>;
}
