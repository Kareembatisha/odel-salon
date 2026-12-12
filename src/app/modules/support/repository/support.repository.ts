import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  SupportInfo,
  SupportMessage,
  SupportMessageIdsRequest,
  SupportMessagesQuery,
} from "../model/support.model";

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface ISupportRepository {
  /** GET /settings/support — needs Setting.View. */
  getInfo(): Observable<ApiResponse<SupportInfo>>;

  /**
   * PUT /settings/support — needs Setting.Edit. Saves the whole form at once: empty / `null` hides a
   * field in the app. 400 with field errors (`Email`, `Social.Instagram`, …).
   */
  updateInfo(payload: SupportInfo): Observable<ApiResponse<null>>;

  /** GET /support-messages — newest first; `meta.additionalData` has `newCount` / `handledCount`. */
  getMessages(query: SupportMessagesQuery): Observable<ApiResponse<SupportMessage[]>>;

  /** PATCH /support-messages/handled — 404 if any id doesn't exist (nothing changes). */
  markHandled(payload: SupportMessageIdsRequest): Observable<ApiResponse<null>>;

  /** DELETE /support-messages (JSON body) — 404 if any id doesn't exist (nothing is deleted). */
  deleteMessages(payload: SupportMessageIdsRequest): Observable<ApiResponse<null>>;
}

/** DI token: `app.providers*.ts` decides whether the API or the mock implementation backs it. */
export const SUPPORT_REPOSITORY = new InjectionToken<ISupportRepository>("SUPPORT_REPOSITORY");
