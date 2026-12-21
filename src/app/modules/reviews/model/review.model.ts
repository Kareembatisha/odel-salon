/**
 * review.model.ts — data contracts for the Reviews (admin) feature.
 * Mirrors API Contract — Reviews (GET /reviews, PATCH /reviews/hide, PATCH /reviews/show,
 * PATCH /reviews/reports/dismiss).
 *
 * Every customer review is published in the app at once — there is no approval step. Staff can
 * HIDE a review (it leaves every average and count in the app and the reports; the customer still
 * sees it on their own booking and is not told) and SHOW it again. A review has two ratings: the
 * barber's and the branch's (1 – 5), and an optional comment.
 *
 * Customers can REPORT a review. An open report waits for staff, who either hide the review or
 * dismiss the reports (the review stays). Both close the reports; reviews are never deleted.
 */

/** Longest hide note (internal; never shown to the customer). */
export const REVIEW_NOTE_MAX_LENGTH = 500;

/** `tab` of GET /reviews. */
export enum ReviewTab {
  All = 0,
  Visible = 1,
  Hidden = 2,
  /** Visible reviews with reports staff haven't handled yet. */
  Reported = 3,
}

/** Why a customer reported a review. */
export enum ReviewReportReason {
  Offensive = 0,
  Spam = 1,
  Other = 2,
}

/** One customer report of a review. Times are UTC. */
export interface ReviewReport {
  id: number;
  customerId: number;
  customerName: string;
  reason: ReviewReportReason;
  /** Optional, max 500 characters. */
  note: string | null;
  createdAt: string;
  /** Both null while the report is open. */
  resolvedAt: string | null;
  resolvedByName: string | null;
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
  /** Reports still waiting for staff; 0 = nothing to handle. */
  openReportsCount: number;
  /** Every report of the review, newest first. */
  reports: ReviewReport[];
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
  reportedCount: number;
}

/** PATCH /reviews/hide body. */
export interface HideReviewsRequest {
  ids: number[];
  /** Optional, internal, max 500 characters. */
  note?: string;
}

/** PATCH /reviews/reports/dismiss body. `ids` are review ids, not report ids. */
export interface DismissReviewReportsRequest {
  ids: number[];
}

/** PATCH /reviews/show body. */
export interface ShowReviewsRequest {
  ids: number[];
}
