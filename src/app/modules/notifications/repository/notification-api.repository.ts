import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  MarkNotificationsReadRequest,
  NotificationItem,
  NotificationsQuery,
} from "../model/notification.model";
import { buildNotificationsParams } from "../utils/notification-query";
import { INotificationRepository } from "./notification.repository";

/**
 * HTTP implementation of {@link INotificationRepository}.
 *
 * Thin pass-through — no mapping or side effects. Errors are surfaced by the error interceptor;
 * this class does not catch them. The live-push side (SignalR hub `/hubs/notifications`) is NOT
 * part of this repository — see `NotificationHubService`.
 */
@Injectable({ providedIn: "root" })
export class NotificationApiRepository implements INotificationRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/notifications`;

  getNotifications(query: NotificationsQuery): Observable<ApiResponse<NotificationItem[]>> {
    return this.http.get<ApiResponse<NotificationItem[]>>(this.url, {
      params: buildNotificationsParams(query),
    });
  }

  getUnreadCount(branchId?: number): Observable<ApiResponse<{ unreadCount: number }>> {
    return this.http.get<ApiResponse<{ unreadCount: number }>>(`${this.url}/unread-count`, {
      params: branchId === undefined ? undefined : { branchId },
    });
  }

  markAsRead(payload: MarkNotificationsReadRequest): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.url}/read`, payload);
  }
}
