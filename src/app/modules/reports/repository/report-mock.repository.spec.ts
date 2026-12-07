import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExportFormat, ReportPeriod, ReportQuery } from "../model/report.model";
import { ReportMockRepository } from "./report-mock.repository";

describe("ReportMockRepository", () => {
  let repo: ReportMockRepository;

  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }
  async function failure(obs: Observable<unknown>): Promise<{ status: number }> {
    try {
      await settle(obs);
    } catch (e) {
      return e as { status: number };
    }
    throw new Error("expected the call to fail");
  }
  const query = (over: Partial<ReportQuery> = {}): ReportQuery => ({
    period: ReportPeriod.Last30Days,
    ...over,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    repo = TestBed.inject(ReportMockRepository);
  });

  afterEach(() => vi.useRealTimers());

  it("gives the report and the barber table", async () => {
    const report = await settle(repo.getReport(query()));
    const barbers = await settle(repo.getBarberReport(query()));

    expect(report.status).toBe(true);
    expect(report.data!.summary.revenue).toBeGreaterThan(0);
    expect(barbers.data!.length).toBeGreaterThan(0);
  });

  it("answers 404 for a branch that doesn't exist, on all three calls", async () => {
    expect((await failure(repo.getReport(query({ branchId: 999 })))).status).toBe(404);
    expect((await failure(repo.getBarberReport(query({ branchId: 999 })))).status).toBe(404);
    expect(
      (
        await failure(
          repo.exportReport({ ...query(), format: ExportFormat.Pdf, barberBranchId: 999 }),
        )
      ).status,
    ).toBe(404);
  });

  describe("a custom period", () => {
    const custom = (from?: string, to?: string) => query({ period: ReportPeriod.Custom, from, to });

    it("needs both real dates, in order, and at most 366 days — otherwise 400", async () => {
      expect((await failure(repo.getReport(custom()))).status).toBe(400);
      expect((await failure(repo.getReport(custom("2026-10-01")))).status).toBe(400);
      expect((await failure(repo.getReport(custom("2026-02-30", "2026-03-01")))).status).toBe(400);
      expect((await failure(repo.getReport(custom("2026-10-18", "2026-10-01")))).status).toBe(400);
      expect((await failure(repo.getReport(custom("2025-01-01", "2026-10-18")))).status).toBe(400);
    });

    it("answers for a valid range", async () => {
      const res = await settle(repo.getReport(custom("2026-10-01", "2026-10-07")));

      expect(res.data!.period.from).toBe("2026-10-01");
      expect(res.data!.revenue.bars).toHaveLength(7);
    });

    it("ignores from / to for the other periods", async () => {
      const res = await settle(repo.getReport(query({ from: "garbage", to: "garbage" })));

      expect(res.status).toBe(true);
    });
  });

  describe("export", () => {
    it("returns an Excel stand-in (CSV) with the sections and the period in its name", async () => {
      const file = await settle(repo.exportReport({ ...query(), format: ExportFormat.Excel }));

      expect(file.filename).toMatch(/^OdelSalon_Report_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/);
      expect(file.blob.type).toContain("text/csv");
      const text = await file.blob.text();
      expect(text).toContain("Summary");
      expect(text).toContain("Barber performance");
      expect(text).toContain("Branch comparison");
    });

    it("returns a PDF with the report's lines", async () => {
      const file = await settle(repo.exportReport({ ...query(), format: ExportFormat.Pdf }));

      expect(file.filename).toMatch(/\.pdf$/);
      expect(file.blob.type).toBe("application/pdf");
      const text = await file.blob.text();
      expect(text.startsWith("%PDF-1.4")).toBe(true);
      expect(text).toContain("%%EOF");
      expect(text).toContain("SUMMARY");
    });
  });
});
