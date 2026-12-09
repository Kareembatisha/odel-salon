import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import { OverviewCounters, OverviewData } from "../model/overview.model";

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface IDashboardRepository {
  /** GET /overview?branchId= — today's picture of ONE branch (`branchId` is required; 404 if unknown). */
  getOverview(branchId: number): Observable<ApiResponse<OverviewData>>;

  /** GET /overview/counters?branchId= — the sidebar badges; no `branchId` = all branches. */
  getCounters(branchId?: number): Observable<ApiResponse<OverviewCounters>>;
}

/** DI token: `app.providers*.ts` decides whether the API or the mock implementation backs it. */
export const DASHBOARD_REPOSITORY = new InjectionToken<IDashboardRepository>(
  "DASHBOARD_REPOSITORY",
);
