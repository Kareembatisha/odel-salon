import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  MarkNotificationsReadRequest,
  NotificationItem,
  NotificationsQuery,
} from "../model/notification.model";

export const NOTIFICATION_REPOSITORY = new InjectionToken<INotificationRepository>(
  "NOTIFICATION_REPOSITORY",
);

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface INotificationRepository {
  /**
   * GET /notifications — a page, newest first. `meta.additionalData.unreadCount` is the bell badge
   * count of the selected branch (see {@link getUnreadCount} for the lighter-weight equivalent).
   */
  getNotifications(query: NotificationsQuery): Observable<ApiResponse<NotificationItem[]>>;

  /** GET /notifications/unread-count — `branchId` optional (omit for all branches). */
  getUnreadCount(branchId?: number): Observable<ApiResponse<{ unreadCount: number }>>;

  /**
   * PATCH /notifications/read — marks read for the current user only; never resolves/settles
   * anything. 404 if any id in `ids` doesn't exist or isn't visible to the user's permissions.
   */
  markAsRead(payload: MarkNotificationsReadRequest): Observable<ApiResponse<null>>;
}
