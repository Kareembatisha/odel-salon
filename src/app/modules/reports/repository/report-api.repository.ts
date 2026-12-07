import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, map } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  BarberReportRow,
  ExportedFile,
  ReportData,
  ReportExportQuery,
  ReportQuery,
} from "../model/report.model";
import { filenameFromDisposition } from "../utils/report-download.util";
import { buildExportParams, buildReportParams } from "../utils/report-query";
import { IReportRepository } from "./report.repository";

/**
 * HTTP implementation of {@link IReportRepository}.
 *
 * Thin pass-through over the `/reports` endpoints. The export is the one call that returns a file:
 * it is read as a blob with the full response so the filename can be taken from Content-Disposition
 * (the backend has to expose that header to the browser — `Access-Control-Expose-Headers`; without
 * it the service falls back to a name built from the period). The file language follows
 * Accept-Language, which the lang interceptor sets for every request.
 */
@Injectable({ providedIn: "root" })
export class ReportApiRepository implements IReportRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/reports`;

  getReport(query: ReportQuery): Observable<ApiResponse<ReportData>> {
    return this.http.get<ApiResponse<ReportData>>(this.url, { params: buildReportParams(query) });
  }

  getBarberReport(query: ReportQuery): Observable<ApiResponse<BarberReportRow[]>> {
    return this.http.get<ApiResponse<BarberReportRow[]>>(`${this.url}/barbers`, {
      params: buildReportParams(query),
    });
  }

  exportReport(query: ReportExportQuery): Observable<ExportedFile> {
    return this.http
      .get(`${this.url}/export`, {
        params: buildExportParams(query),
        observe: "response",
        responseType: "blob",
      })
      .pipe(
        map((res) => ({
          blob: res.body as Blob,
          filename: filenameFromDisposition(res.headers.get("Content-Disposition")),
        })),
      );
  }
}
