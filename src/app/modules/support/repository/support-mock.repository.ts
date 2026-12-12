import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Observable } from "rxjs";

import { MockDb } from "@core/mock/mock-db";
import { mockFail, mockReply, mockReplyWithMeta } from "@core/mock/mock-responses";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../auth/service/auth.service";
import {
  SupportInfo,
  SupportMessage,
  SupportMessageIdsRequest,
  SupportMessageStatus,
  SupportMessagesQuery,
} from "../model/support.model";
import { ISupportRepository } from "./support.repository";

/**
 * In-memory implementation of {@link ISupportRepository}, backed by the shared {@link MockDb}.
 * Follows the contract's rules: newest first, `search` matches the customer's name, email, phone or
 * the message, the tab counts follow the search but not the status, marking handled keeps the first
 * handled time and staff name, and an unknown id is a 404 that changes nothing.
 */
@Injectable({ providedIn: "root" })
export class SupportMockRepository implements ISupportRepository {
  private readonly db = inject(MockDb);
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);

  getInfo(): Observable<ApiResponse<SupportInfo>> {
    return mockReply<SupportInfo>({
      ...this.db.supportInfo,
      social: { ...this.db.supportInfo.social },
    });
  }

  updateInfo(payload: SupportInfo): Observable<ApiResponse<null>> {
    this.db.supportInfo = { ...payload, social: { ...payload.social } };
    return mockReply(null, "Settings Updated Successfully");
  }

  getMessages(q: SupportMessagesQuery): Observable<ApiResponse<SupportMessage[]>> {
    const term = (q.search ?? "").trim().toLowerCase();
    const matching = this.db.supportMessages.filter(
      (m) =>
        !term ||
        m.customerName.toLowerCase().includes(term) ||
        m.email.toLowerCase().includes(term) ||
        m.phoneNumber.toLowerCase().includes(term) ||
        m.message.toLowerCase().includes(term),
    );
    const inTab = matching
      .filter((m) => q.status === undefined || m.status === q.status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);

    const start = (q.pageNumber - 1) * q.pageSize;
    const totalPages = Math.max(1, Math.ceil(inTab.length / q.pageSize));

    return mockReplyWithMeta(
      inTab.slice(start, start + q.pageSize).map((m) => ({ ...m })),
      {
        currentPage: q.pageNumber,
        pageSize: q.pageSize,
        totalPages,
        totalCount: inTab.length,
        hasPreviousPage: q.pageNumber > 1,
        hasNextPage: q.pageNumber < totalPages,
        additionalData: {
          newCount: matching.filter((m) => m.status === SupportMessageStatus.New).length,
          handledCount: matching.filter((m) => m.status === SupportMessageStatus.Handled).length,
        },
      },
    );
  }

  markHandled(payload: SupportMessageIdsRequest): Observable<ApiResponse<null>> {
    const found = this.find(payload.ids);
    if (!found) return this.notFound();

    const now = new Date().toISOString();
    const by = this.auth.currentUser()?.fullName ?? "Admin";
    for (const message of found) {
      if (message.status === SupportMessageStatus.Handled) continue;
      message.status = SupportMessageStatus.Handled;
      message.handledAt = now;
      message.handledByName = by;
    }
    return mockReply(null, "Support message Updated Successfully");
  }

  deleteMessages(payload: SupportMessageIdsRequest): Observable<ApiResponse<null>> {
    if (!this.find(payload.ids)) return this.notFound();

    this.db.supportMessages = this.db.supportMessages.filter((m) => !payload.ids.includes(m.id));
    return mockReply(null, "Support message Deleted Successfully");
  }

  /** The messages with these ids, or `null` when any of them doesn't exist. */
  private find(ids: number[]): SupportMessage[] | null {
    const found = ids.map((id) => this.db.supportMessages.find((m) => m.id === id));
    return found.some((m) => !m) ? null : (found as SupportMessage[]);
  }

  private notFound(): Observable<never> {
    return mockFail(this.notify, this.translate.instant("SUPPORT.ERRORS.NOT_FOUND"), 404);
  }
}
