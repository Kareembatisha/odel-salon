import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Observable, delay, of } from "rxjs";

import { MockDb } from "@core/mock/mock-db";
import { buildMockBarberReport, buildMockReport } from "@core/mock/mock-reports";
import { MOCK_DELAY_MS, mockFail, mockInvalid, mockReply } from "@core/mock/mock-responses";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  BarberReportRow,
  ExportFormat,
  ExportedFile,
  ReportData,
  ReportExportQuery,
  ReportPeriod,
  ReportQuery,
} from "../model/report.model";
import { resolvePeriod, validateCustomRange } from "../utils/report-range.util";
import { IReportRepository } from "./report.repository";
import { buildPdf, reportCsv, reportLines } from "../utils/report-export.util";

/**
 * In-memory implementation of {@link IReportRepository}.
 *
 * The numbers are generated (see `core/mock/mock-reports.ts`): deterministic and internally
 * consistent, so the page can be developed and demoed without a backend. It enforces the API's
 * rules: 404 for an unknown `branchId` / `barberBranchId`, 400 for a Custom period without valid
 * dates (both, real, `to` ≥ `from`, at most 366 days), and the dates are ignored for the other
 * periods.
 *
 * The export returns a real file so the download flow can be tried, but NOT the real format: Excel
 * is a CSV (`.csv`) and the PDF is a one-page text PDF — the backend builds the real ones.
 */
@Injectable({ providedIn: "root" })
export class ReportMockRepository implements IReportRepository {
  private readonly db = inject(MockDb);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);

  getReport(q: ReportQuery): Observable<ApiResponse<ReportData>> {
    const problem = this.check(q);
    if (problem) return problem;
    return mockReply(buildMockReport(this.db, q));
  }

  getBarberReport(q: ReportQuery): Observable<ApiResponse<BarberReportRow[]>> {
    const problem = this.check(q);
    if (problem) return problem;
    return mockReply(buildMockBarberReport(this.db, q));
  }

  exportReport(q: ReportExportQuery): Observable<ExportedFile> {
    const problem = this.check(q) ?? this.checkBranch(q.barberBranchId);
    if (problem) return problem;

    const barberBranch = q.barberBranchId ?? q.branchId;
    const report = buildMockReport(this.db, q);
    const barbers = buildMockBarberReport(this.db, { ...q, branchId: barberBranch });
    const range = resolvePeriod(q.period, q.from, q.to);
    const base = `OdelSalon_Report_${range.from}_${range.to}`;

    const file: ExportedFile =
      q.format === ExportFormat.Pdf
        ? {
            blob: new Blob([buildPdf(reportLines(report, barbers))], { type: "application/pdf" }),
            filename: `${base}.pdf`,
          }
        : {
            blob: new Blob(["\ufeff" + reportCsv(report, barbers)], {
              type: "text/csv;charset=utf-8",
            }),
            filename: `${base}.csv`,
          };
    return of(file).pipe(delay(MOCK_DELAY_MS));
  }

  // ----------------------------------------------------------
  // Rules
  // ----------------------------------------------------------

  /** The first rule the query breaks, as a failing response, or `null`. */
  private check(q: ReportQuery): Observable<never> | null {
    if (q.period === ReportPeriod.Custom) {
      const problem = validateCustomRange(q.from ?? "", q.to ?? "");
      if (problem !== "ok") {
        return mockInvalid(
          this.notify,
          problem === "required" || problem === "invalid" ? "From" : "To",
          `REPORTS.ERRORS.RANGE_${problem.toUpperCase()}`,
        );
      }
    }
    return this.checkBranch(q.branchId);
  }

  private checkBranch(branchId: number | undefined): Observable<never> | null {
    if (branchId !== undefined && !this.db.branches.some((b) => b.id === branchId)) {
      return mockFail(this.notify, this.translate.instant("REPORTS.ERRORS.BRANCH_NOT_FOUND"), 404);
    }
    return null;
  }
}
