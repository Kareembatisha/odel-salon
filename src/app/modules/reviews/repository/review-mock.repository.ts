import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Observable } from "rxjs";

import { MockDb, MockReview } from "@core/mock/mock-db";
import { mockFail, mockInvalid, mockReply, mockReplyWithMeta } from "@core/mock/mock-responses";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../auth/service/auth.service";
import {
  DismissReviewReportsRequest,
  HideReviewsRequest,
  REVIEW_NOTE_MAX_LENGTH,
  ReviewListItem,
  ReviewTab,
  ReviewsQuery,
  ShowReviewsRequest,
} from "../model/review.model";
import { isLowRating } from "../utils/review-tabs.util";
import { IReviewRepository } from "./review.repository";

/**
 * In-memory implementation of {@link IReviewRepository}.
 *
 * Reads from and writes to the shared {@link MockDb}. A review holds only its ratings, comment and
 * hidden state; the customer, barber, branch and booked items come from the booking it belongs to,
 * like the real API's flat list. It follows the same rules as the backend: filters are all
 * optional (`stars` = the barber's stars; low rating = the barber or the branch got 2 or fewer),
 * `search` matches the customer's name or the comment, the tab counts follow every filter but the
 * tab, hiding is all-or-nothing (404 for an unknown id) and keeps the first hidden time, user and
 * note of a review that is already hidden, and showing clears them. Hiding, showing a hidden
 * review and dismissing all close its open reports.
 */
@Injectable({ providedIn: "root" })
export class ReviewMockRepository implements IReviewRepository {
  private readonly db = inject(MockDb);
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);

  // ----------------------------------------------------------
  // Read Operations
  // ----------------------------------------------------------

  /** Reviews filtered by branch, barber, stars, low rating and search, newest first; tab counts ignore the tab. */
  getReviews(q: ReviewsQuery): Observable<ApiResponse<ReviewListItem[]>> {
    const term = (q.search ?? "").trim().toLowerCase();

    const matching = this.db.reviews
      .map((r) => this.toListItem(r))
      .filter(
        (r) =>
          (q.branchId === undefined || r.branchId === q.branchId) &&
          (q.barberId === undefined || r.barberId === q.barberId) &&
          (q.stars === undefined || r.barberRating === q.stars) &&
          (!q.lowRatingOnly || r.isLowRating) &&
          (!term ||
            r.customerName.toLowerCase().includes(term) ||
            (r.comment ?? "").toLowerCase().includes(term)),
      );

    const inTab = matching
      .filter((r) => this.isInTab(r, q.tab))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);

    const start = (q.pageNumber - 1) * q.pageSize;
    const totalPages = Math.max(1, Math.ceil(inTab.length / q.pageSize));

    return mockReplyWithMeta(inTab.slice(start, start + q.pageSize), {
      currentPage: q.pageNumber,
      pageSize: q.pageSize,
      totalPages,
      totalCount: inTab.length,
      hasPreviousPage: q.pageNumber > 1,
      hasNextPage: q.pageNumber < totalPages,
      additionalData: {
        allCount: matching.length,
        visibleCount: matching.filter((r) => !r.isHidden).length,
        hiddenCount: matching.filter((r) => r.isHidden).length,
        reportedCount: matching.filter((r) => this.isInTab(r, ReviewTab.Reported)).length,
      },
    });
  }

  // ----------------------------------------------------------
  // Write Operations
  // ----------------------------------------------------------

  /**
   * Hide reviews. 400 for an empty list or a note over 500 characters, 404 when any id is unknown
   * (nothing is changed). A review that is already hidden keeps its first hidden time, user, note.
   */
  hideReviews(payload: HideReviewsRequest): Observable<ApiResponse<null>> {
    if (!payload.ids.length) return mockInvalid(this.notify, "Ids", "REVIEWS.ERRORS.IDS_REQUIRED");
    if ((payload.note ?? "").length > REVIEW_NOTE_MAX_LENGTH) {
      return mockInvalid(this.notify, "Note", "REVIEWS.ERRORS.NOTE_TOO_LONG");
    }

    const found = this.find(payload.ids);
    if (!found) return this.notFound();

    const now = new Date().toISOString();
    const by = this.staffName();
    const note = payload.note?.trim() || null;

    for (const review of found) {
      this.closeReports(review, now, by);
      if (review.hiddenAt !== null) continue;
      review.hiddenAt = now;
      review.hiddenByName = by;
      review.hideNote = note;
    }
    return mockReply(null, "Rating Updated Successfully");
  }

  /** Show reviews again (clears the hidden time, user and note). 404 when any id is unknown; visible ones stay as they are. */
  showReviews(payload: ShowReviewsRequest): Observable<ApiResponse<null>> {
    if (!payload.ids.length) return mockInvalid(this.notify, "Ids", "REVIEWS.ERRORS.IDS_REQUIRED");

    const found = this.find(payload.ids);
    if (!found) return this.notFound();

    const now = new Date().toISOString();
    const by = this.staffName();
    for (const review of found) {
      if (review.hiddenAt !== null) this.closeReports(review, now, by);
      review.hiddenAt = null;
      review.hiddenByName = null;
      review.hideNote = null;
    }
    return mockReply(null, "Rating Updated Successfully");
  }

  /** Keep the reviews published and close their open reports. 404 when any id is unknown. */
  dismissReports(payload: DismissReviewReportsRequest): Observable<ApiResponse<null>> {
    if (!payload.ids.length) return mockInvalid(this.notify, "Ids", "REVIEWS.ERRORS.IDS_REQUIRED");

    const found = this.find(payload.ids);
    if (!found) return this.notFound();

    const now = new Date().toISOString();
    for (const review of found) this.closeReports(review, now, this.staffName());
    return mockReply(null, "Rating Updated Successfully");
  }

  // ----------------------------------------------------------
  // Internals
  // ----------------------------------------------------------

  private staffName(): string {
    return this.auth.currentUser()?.fullName ?? "Admin";
  }

  private closeReports(review: MockReview, at: string, by: string): void {
    for (const report of review.reports) {
      if (report.resolvedAt !== null) continue;
      report.resolvedAt = at;
      report.resolvedByName = by;
    }
  }

  private isInTab(r: ReviewListItem, tab: ReviewTab): boolean {
    switch (tab) {
      case ReviewTab.Visible:
        return !r.isHidden;
      case ReviewTab.Hidden:
        return r.isHidden;
      case ReviewTab.Reported:
        return !r.isHidden && r.openReportsCount > 0;
      default:
        return true;
    }
  }

  /** The reviews of those ids, or `null` when any id doesn't exist. */
  private find(ids: number[]): MockReview[] | null {
    const found = ids.map((id) => this.db.reviews.find((r) => r.id === id));
    return found.every((r) => r !== undefined) ? (found as MockReview[]) : null;
  }

  private notFound(): Observable<never> {
    return mockFail(this.notify, this.translate.instant("REVIEWS.ERRORS.NOT_FOUND"), 404);
  }

  private toListItem(r: MockReview): ReviewListItem {
    const booking = this.db.bookings.find((b) => b.id === r.bookingId);
    const branch = this.db.branches.find((b) => b.id === booking?.branchId);

    return {
      id: r.id,
      bookingId: r.bookingId,
      bookingNumber: booking?.bookingNumber ?? "",
      customerId: booking?.customerId ?? 0,
      customerName: this.db.customers.find((c) => c.id === booking?.customerId)?.fullName ?? "",
      barberId: booking?.barberId ?? 0,
      barberName: this.db.barbers.find((b) => b.id === booking?.barberId)?.fullName ?? "",
      branchId: booking?.branchId ?? 0,
      branchNameAr: branch?.nameAr ?? "",
      branchNameEn: branch?.nameEn ?? "",
      items: (booking?.items ?? []).map((i) => ({ nameAr: i.nameAr, nameEn: i.nameEn })),
      barberRating: r.barberRating,
      branchRating: r.branchRating,
      isLowRating: isLowRating(r.barberRating, r.branchRating),
      comment: r.comment,
      createdAt: r.createdAt,
      isHidden: r.hiddenAt !== null,
      hiddenAt: r.hiddenAt,
      hiddenByName: r.hiddenByName,
      hideNote: r.hideNote,
      openReportsCount: r.reports.filter((p) => p.resolvedAt === null).length,
      reports: [...r.reports]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((p) => ({
          ...p,
          customerName: this.db.customers.find((c) => c.id === p.customerId)?.fullName ?? "",
        })),
    };
  }
}
