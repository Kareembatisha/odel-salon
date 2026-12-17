import { HttpParams } from "@angular/common/http";

import { NotificationsQuery } from "../model/notification.model";

/** Builds GET /notifications query params (branchId, unreadOnly, pageNumber, pageSize). */
export function buildNotificationsParams(q: NotificationsQuery): HttpParams {
  let params = new HttpParams().set("pageNumber", q.pageNumber).set("pageSize", q.pageSize);
  if (q.branchId !== undefined) params = params.set("branchId", q.branchId);
  if (q.unreadOnly !== undefined) params = params.set("unreadOnly", q.unreadOnly);
  return params;
}
