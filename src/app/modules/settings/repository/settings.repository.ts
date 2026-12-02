import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  SettingsData,
  SettingsPolicies,
  UpdatePoliciesPayload,
  UpdateSettingsPayload,
} from "../model/settings.model";

export const SETTINGS_REPOSITORY = new InjectionToken<ISettingsRepository>("SETTINGS_REPOSITORY");

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface ISettingsRepository {
  /** GET /settings (`Setting.View`) — the salon-wide settings, one record for all branches. */
  getSettings(): Observable<ApiResponse<SettingsData>>;

  /**
   * PUT /settings (`Setting.Edit`) — the whole page every time. `cancelReasons` is the full list:
   * existing ones keep their `id`, new ones send `null`, left-out ones are deleted. 400 with errors
   * keyed by field name (`minimumNoticeMinutes`, `walletsEnabled`, `cancelReasons[0].nameAr` …).
   */
  updateSettings(payload: UpdateSettingsPayload): Observable<ApiResponse<null>>;

  /** GET /settings/policies (`Setting.View`) — Terms and Privacy policy, HTML, in both languages. */
  getPolicies(): Observable<ApiResponse<SettingsPolicies>>;

  /**
   * PUT /settings/policies (`Setting.Edit`) — all 4 fields every time; empty or null clears one.
   * The server cleans the HTML on save, so show the value read back from GET afterwards.
   */
  updatePolicies(payload: UpdatePoliciesPayload): Observable<ApiResponse<null>>;
}
