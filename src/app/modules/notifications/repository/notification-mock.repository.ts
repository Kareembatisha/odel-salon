import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Observable } from "rxjs";

import { MockNotification, MockDb } from "@core/mock/mock-db";
import { mockFail, mockReply, mockReplyWithMeta } from "@core/mock/mock-responses";
import { NotificationService } from "@core/services/notification.service";
import { LanguageService } from "@core/services/language.service";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  MarkNotificationsReadRequest,
  NotificationItem,
  NotificationState,
  NotificationsQuery,
} from "../model/notification.model";
import { INotificationRepository } from "./notification.repository";

/** Largest page the API serves. */
const MAX_PAGE_SIZE = 100;

/**
 * In-memory implementation of {@link INotificationRepository}.
 *
 * Works on the same `MockDb.notifications` rows the mock seeds against existing bookings,
 * reviews and support messages (see `mock-notifications.ts`), so clicking one opens something
 * real. `isRead` is simulated with a single `readByCurrentUser` flag per row — there is only ever
 * one signed-in user in this mock, unlike the real per-user read table.
 */
@Injectable({ providedIn: "root" })
export class NotificationMockRepository implements INotificationRepository {
  private readonly db = inject(MockDb);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  getNotifications(q: NotificationsQuery): Observable<ApiResponse<NotificationItem[]>> {
    const ofBranch = this.db.notifications.filter(
      (n) => q.branchId === undefined || n.branchId === null || n.branchId === q.branchId,
    );
    const matches = ofBranch.filter((n) => !q.unreadOnly || !this.isRead(n));
    matches.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);

    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, q.pageSize));
    const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    const pageNumber = Math.max(1, q.pageNumber);
    const start = (pageNumber - 1) * pageSize;

    return mockReplyWithMeta(
      matches.slice(start, start + pageSize).map((n) => this.toItem(n)),
      {
        currentPage: pageNumber,
        pageSize,
        totalPages,
        totalCount: matches.length,
        hasPreviousPage: pageNumber > 1,
        hasNextPage: pageNumber < totalPages,
        additionalData: { unreadCount: this.unreadCountOf(ofBranch) },
      },
    );
  }

  getUnreadCount(branchId?: number): Observable<ApiResponse<{ unreadCount: number }>> {
    const ofBranch = this.db.notifications.filter(
      (n) => branchId === undefined || n.branchId === null || n.branchId === branchId,
    );
    return mockReply({ unreadCount: this.unreadCountOf(ofBranch) });
  }

  markAsRead(payload: MarkNotificationsReadRequest): Observable<ApiResponse<null>> {
    if (payload.ids && payload.ids.length > 0) {
      const missing = payload.ids.filter((id) => !this.db.notifications.some((n) => n.id === id));
      if (missing.length > 0) {
        return this.fail("NOTIFICATIONS.ERRORS.NOT_FOUND", 404);
      }
      for (const id of payload.ids) {
        const row = this.db.notifications.find((n) => n.id === id);
        if (row) row.readByCurrentUser = true;
      }
      return mockReply(null);
    }

    // No `ids`: mark all as read, in `branchId` if given, every branch otherwise.
    for (const row of this.db.notifications) {
      if (payload.branchId == null || row.branchId === null || row.branchId === payload.branchId) {
        row.readByCurrentUser = true;
      }
    }
    return mockReply(null);
  }

  // ----------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------

  private isRead(n: MockNotification): boolean {
    return n.state === NotificationState.Resolved || n.readByCurrentUser;
  }

  private unreadCountOf(rows: readonly MockNotification[]): number {
    return rows.filter((n) => !this.isRead(n)).length;
  }

  private fail(key: string, status: number): Observable<never> {
    return mockFail(this.notify, this.translate.instant(key), status);
  }

  private toItem(n: MockNotification): NotificationItem {
    const ar = this.language.currentLang() === "ar";
    return {
      id: n.id,
      type: n.type,
      title: ar ? n.titleAr : n.titleEn,
      body: ar ? n.bodyAr : n.bodyEn,
      branchId: n.branchId,
      branchNameAr: n.branchNameAr,
      branchNameEn: n.branchNameEn,
      bookingId: n.bookingId,
      bookingNumber: n.bookingNumber,
      cardPaymentId: n.cardPaymentId,
      supportMessageId: n.supportMessageId,
      state: n.state,
      resolvedBy: n.resolvedBy,
      isRead: this.isRead(n),
      createdAt: n.createdAt,
    };
  }
}
