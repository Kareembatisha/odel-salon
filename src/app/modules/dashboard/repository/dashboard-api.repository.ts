import { HttpClient, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import { OverviewCounters, OverviewData } from "../model/overview.model";
import { IDashboardRepository } from "./dashboard.repository";

@Injectable({ providedIn: "root" })
export class DashboardApiRepository implements IDashboardRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/overview`;

  getOverview(branchId: number): Observable<ApiResponse<OverviewData>> {
    return this.http.get<ApiResponse<OverviewData>>(this.url, {
      params: new HttpParams().set("branchId", branchId),
    });
  }

  getCounters(branchId?: number): Observable<ApiResponse<OverviewCounters>> {
    let params = new HttpParams();
    if (branchId !== undefined) params = params.set("branchId", branchId);
    return this.http.get<ApiResponse<OverviewCounters>>(`${this.url}/counters`, { params });
  }
}
