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

// ============================================================
// The mock files
// ============================================================

/** What both mock files say, one line each (English, for the mock only). */
function reportLines(report: ReportData, barbers: BarberReportRow[]): string[] {
  const s = report.summary;
  return [
    "Odel Salon - Report (mock file)",
    `Period: ${report.period.from} to ${report.period.to}`,
    "",
    "SUMMARY",
    `Revenue: EGP ${s.revenue}`,
    `Bookings: ${s.bookingsCount} (completed ${s.completedCount}, cancelled ${s.cancelledCount}, no-show ${s.noShowCount})`,
    `Missed rate: ${s.missedRate ?? "-"} %`,
    `No-show fees: EGP ${s.penaltiesTotal}`,
    `Points used: ${s.pointsUsed} (EGP ${s.pointsDiscount})`,
    `Average rating: ${s.averageRating ?? "-"} (${s.reviewsCount} reviews)`,
    "",
    "BY BOOKING TYPE",
    ...report.bookingTypes.map((t) => `Type ${t.type}: ${t.count} (${t.percent} %)`),
    "",
    "MOST BOOKED",
    ...report.mostBooked.map((m) => `${m.nameEn}: ${m.count}`),
    "",
    "BRANCHES",
    ...report.branches.map((b) => `${b.nameEn}: EGP ${b.revenue}, ${b.bookingsCount} bookings`),
    "",
    "BARBERS",
    ...barbers.map((b) => `${b.fullName}: ${b.completedSessions} sessions, EGP ${b.revenue}`),
  ];
}

const csvCell = (v: string | number | null): string => {
  const text = v === null ? "" : String(v);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The sections of the report as CSV (the mock's stand-in for the Excel workbook). */
function reportCsv(report: ReportData, barbers: BarberReportRow[]): string {
  const table = (
    title: string,
    header: string[],
    rows: Array<Array<string | number | null>>,
  ): string[] => [
    title,
    header.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
    "",
  ];

  return [
    ...table("Summary", ["Metric", "Value"], Object.entries(report.summary)),
    ...table(
      "Revenue",
      ["Date", "Revenue", "Closed"],
      report.revenue.bars.map((b) => [b.date, b.revenue, b.isClosed ? "yes" : "no"]),
    ),
    ...table(
      "By booking type",
      ["Type", "Count", "Percent"],
      report.bookingTypes.map((t) => [t.type, t.count, t.percent]),
    ),
    ...table(
      "Most booked",
      ["Name", "Count"],
      report.mostBooked.map((m) => [m.nameEn, m.count]),
    ),
    ...table(
      "Barber performance",
      ["Barber", "Sessions", "Revenue", "Rating", "Reviews", "No-shows", "Home visits"],
      barbers.map((b) => [
        b.fullName,
        b.completedSessions,
        b.revenue,
        b.averageRating,
        b.reviewsCount,
        b.noShows,
        b.homeVisits,
      ]),
    ),
    ...table(
      "Branch comparison",
      ["Branch", "Revenue", "Bookings", "Missed rate", "Rating"],
      report.branches.map((b) => [
        b.nameEn,
        b.revenue,
        b.bookingsCount,
        b.missedRate,
        b.averageRating,
      ]),
    ),
  ].join("\r\n");
}

/** A one-page PDF with the lines as plain text (Helvetica; anything outside ASCII becomes "?"). */
function buildPdf(lines: string[]): string {
  const esc = (t: string): string => t.replace(/[^\x20-\x7e]/g, "?").replace(/([\\()])/g, "\\$1");
  const text = lines
    .slice(0, 52)
    .map((l, i) => `BT /F1 10 Tf 40 ${800 - i * 14} Td (${esc(l)}) Tj ET`)
    .join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}
