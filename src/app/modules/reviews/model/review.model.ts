/**
 * review.model.ts — data contracts for the Reviews (admin) feature.
 * Mirrors API Contract — Reviews (GET /reviews, PATCH /reviews/hide, PATCH /reviews/show).
 *
 * Every customer review is published in the app at once — there is no approval step. Staff can
 * HIDE a review (it leaves every average and count in the app and the reports; the customer still
 * sees it on their own booking and is not told) and SHOW it again. A review has two ratings: the
 * barber's and the branch's (1 – 5), and an optional comment.
 */

/** Longest hide note (internal; never shown to the customer). */
export const REVIEW_NOTE_MAX_LENGTH = 500;

/** `tab` of GET /reviews. */
export enum ReviewTab {
  All = 0,
  Visible = 1,
  Hidden = 2,
}

/** What was booked: a service, package or offer. */
export interface ReviewItemName {
  nameAr: string;
  nameEn: string;
}

/** GET /reviews → data[] (newest first). Times are UTC. */
export interface ReviewListItem {
  id: number;
  bookingId: number;
  bookingNumber: string;
  customerId: number;
  customerName: string;
  barberId: number;
  barberName: string;
  branchId: number;
  branchNameAr: string;
  branchNameEn: string;
  items: ReviewItemName[];
  /** 1 – 5. */
  barberRating: number;
  /** 1 – 5. */
  branchRating: number;
  /** The barber or the branch got 2 stars or fewer. */
  isLowRating: boolean;
  /** Null when the customer left stars only. */
  comment: string | null;
  createdAt: string;
  isHidden: boolean;
  /** The four below are filled only while the review is hidden. */
  hiddenAt: string | null;
  hiddenByName: string | null;
  /** Internal note — never shown to the customer. */
  hideNote: string | null;
}

/** GET /reviews query. Every filter is optional; page size defaults to 20 (max 100). */
export interface ReviewsQuery {
  tab: ReviewTab;
  branchId?: number;
  barberId?: number;
  /** The barber's stars, 1 – 5. */
  stars?: number;
  /** Only reviews where the barber or the branch got 2 stars or fewer. */
  lowRatingOnly?: boolean;
  /** Matches the customer's name or the comment. */
  search?: string;
  pageNumber: number;
  pageSize: number;
}

/** `meta.additionalData` of GET /reviews: the count of each tab (they follow every filter but the tab). */
export interface ReviewsSummary {
  allCount: number;
  visibleCount: number;
  hiddenCount: number;
}

/** PATCH /reviews/hide body. */
export interface HideReviewsRequest {
  ids: number[];
  /** Optional, internal, max 500 characters. */
  note?: string;
}

/** PATCH /reviews/show body. */
export interface ShowReviewsRequest {
  ids: number[];
}
