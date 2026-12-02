import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  SettingsData,
  SettingsPolicies,
  UpdatePoliciesPayload,
  UpdateSettingsPayload,
} from "../model/settings.model";
import { ISettingsRepository } from "./settings.repository";

/**
 * HTTP implementation of {@link ISettingsRepository}.
 *
 * Thin pass-through over `/settings` and `/settings/policies` — no mapping or side effects. Errors
 * (400 / 403) are surfaced by the error interceptor; this class does not catch them.
 */
@Injectable({ providedIn: "root" })
export class SettingsApiRepository implements ISettingsRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/settings`;

  getSettings(): Observable<ApiResponse<SettingsData>> {
    return this.http.get<ApiResponse<SettingsData>>(this.url);
  }

  updateSettings(payload: UpdateSettingsPayload): Observable<ApiResponse<null>> {
    return this.http.put<ApiResponse<null>>(this.url, payload);
  }

  getPolicies(): Observable<ApiResponse<SettingsPolicies>> {
    return this.http.get<ApiResponse<SettingsPolicies>>(`${this.url}/policies`);
  }

  updatePolicies(payload: UpdatePoliciesPayload): Observable<ApiResponse<null>> {
    return this.http.put<ApiResponse<null>>(`${this.url}/policies`, payload);
  }
}
