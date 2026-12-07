import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  BarberReportRow,
  ExportedFile,
  ReportData,
  ReportExportQuery,
  ReportQuery,
} from "../model/report.model";

export const REPORT_REPOSITORY = new InjectionToken<IReportRepository>("REPORT_REPOSITORY");

/** Contract shared by the HTTP and mock repositories (pure data access). */
export interface IReportRepository {
  /** GET /reports — everything on the page but the barber table; 404 when `branchId` doesn't exist. */
  getReport(query: ReportQuery): Observable<ApiResponse<ReportData>>;

  /** GET /reports/barbers — the barber table, with its own branch picker (`branchId`). */
  getBarberReport(query: ReportQuery): Observable<ApiResponse<BarberReportRow[]>>;

  /**
   * GET /reports/export — the FILE itself (not the JSON wrapper), downloaded as a blob. Errors
   * (400 / 401 / 403 / 404) still come back as JSON, which Angular delivers as a Blob here.
   */
  exportReport(query: ReportExportQuery): Observable<ExportedFile>;
}
