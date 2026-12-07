import { TestBed } from "@angular/core/testing";
import { Observable, Subject, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { BookingType } from "@modules/bookings/model/booking.model";
import {
  BarberReportRow,
  ExportFormat,
  ExportedFile,
  ReportData,
  ReportExportQuery,
  ReportPeriod,
  ReportQuery,
} from "../model/report.model";
import { REPORT_REPOSITORY } from "../repository/report.repository";
import { ReportsService } from "./reports.service";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

const data = (from = "2026-09-19", to = "2026-10-18"): ReportData =>
  ({
    period: { from, to, previousFrom: "2026-08-20", previousTo: "2026-09-18" },
    summary: { revenue: 1 },
  }) as ReportData;

const barber = (id: number): BarberReportRow => ({
  barberId: id,
  fullName: `Barber ${id}`,
  imageUrl: null,
  isActive: true,
  completedSessions: 10,
  revenue: 100,
  averageRating: null,
  reviewsCount: 0,
  noShows: 0,
  homeVisits: 0,
});

describe("ReportsService", () => {
  let service: ReportsService;
  let reportCalls: ReportQuery[];
  let barberCalls: ReportQuery[];
  let exportCalls: ReportExportQuery[];
  let report: () => Observable<ApiResponse<ReportData>>;
  let barbers: () => Observable<ApiResponse<BarberReportRow[]>>;
  let exported: () => Observable<ExportedFile>;
  let saved: Array<{ name: string; type: string }>;

  beforeEach(() => {
    reportCalls = [];
    barberCalls = [];
    exportCalls = [];
    saved = [];
    report = () => of(ok(data()));
    barbers = () => of(ok([barber(4), barber(7)]));
    exported = () =>
      of({
        blob: new Blob(["x"], { type: "application/pdf" }),
        filename: "OdelSalon_Report_a_b.pdf",
      });

    // capture what is saved: the temporary download link
    Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ name: this.download, type: "" });
    });

    TestBed.configureTestingModule({
      providers: [
        {
          provide: REPORT_REPOSITORY,
          useValue: {
            getReport: (q: ReportQuery) => {
              reportCalls.push(q);
              return report();
            },
            getBarberReport: (q: ReportQuery) => {
              barberCalls.push(q);
              return barbers();
            },
            exportReport: (q: ReportExportQuery) => {
              exportCalls.push(q);
              return exported();
            },
          },
        },
      ],
    });
    service = TestBed.inject(ReportsService);
  });

  afterEach(() => vi.restoreAllMocks());

  describe("opening", () => {
    it("loads both calls on the last 30 days, every branch, every type", () => {
      service.initialize();

      expect(reportCalls.at(-1)).toEqual({
        period: ReportPeriod.Last30Days,
        branchId: undefined,
        type: undefined,
      });
      expect(barberCalls.at(-1)).toEqual({
        period: ReportPeriod.Last30Days,
        branchId: undefined,
        type: undefined,
      });
      expect(service.report()?.period.from).toBe("2026-09-19");
      expect(service.barbers()).toHaveLength(2);
      expect(service.loading()).toBe(false);
    });

    it("forgets an earlier visit's filters", () => {
      service.initialize();
      service.setBranch(3);
      service.setType(BookingType.Vip);
      service.setPeriod(ReportPeriod.Today);

      service.initialize();

      expect(service.filters()).toEqual({ period: ReportPeriod.Last30Days, from: "", to: "" });
      expect(service.barberBranchId()).toBeUndefined();
    });
  });

  describe("filters reload both calls", () => {
    beforeEach(() => service.initialize());

    it("a branch", () => {
      service.setBranch(3);

      expect(reportCalls.at(-1)).toMatchObject({ branchId: 3 });
      expect(barberCalls.at(-1)).toMatchObject({ branchId: 3 });
    });

    it("a booking type — Regular (0) included", () => {
      service.setType(BookingType.Regular);

      expect(reportCalls.at(-1)).toMatchObject({ type: 0 });
      service.setType(undefined);
      expect(reportCalls.at(-1)?.type).toBeUndefined();
    });

    it("a period, and a click on the current period does nothing", () => {
      service.setPeriod(ReportPeriod.Last7Days);
      expect(reportCalls.at(-1)).toMatchObject({ period: ReportPeriod.Last7Days });

      const calls = reportCalls.length;
      service.setPeriod(ReportPeriod.Last7Days);
      expect(reportCalls).toHaveLength(calls);
    });
  });

  describe("custom range", () => {
    beforeEach(() => service.initialize());

    it("sends no request until the range is valid, and says what is wrong", () => {
      const calls = reportCalls.length;

      service.setPeriod(ReportPeriod.Custom);
      expect(service.rangeProblem()).toBe("required");
      expect(reportCalls).toHaveLength(calls);

      service.setCustomRange("2026-10-18", "2026-10-01");
      expect(service.rangeProblem()).toBe("order");
      expect(reportCalls).toHaveLength(calls);

      service.setCustomRange("2026-10-01", "2026-10-18");
      expect(service.rangeProblem()).toBe("ok");
      expect(reportCalls.at(-1)).toEqual({
        period: ReportPeriod.Custom,
        branchId: undefined,
        type: undefined,
        from: "2026-10-01",
        to: "2026-10-18",
      });
    });

    it("has no range problem for the other periods, and sends no dates for them", () => {
      service.setPeriod(ReportPeriod.Custom);
      service.setCustomRange("2026-10-01", "2026-10-18");
      service.setPeriod(ReportPeriod.Last7Days);

      expect(service.rangeProblem()).toBe("ok");
      expect(reportCalls.at(-1)?.from).toBeUndefined();
    });

    it("does not load a branch or type change while the range is invalid", () => {
      service.setPeriod(ReportPeriod.Custom);
      const calls = reportCalls.length;

      service.setBranch(3);
      service.setType(BookingType.Home);

      expect(reportCalls).toHaveLength(calls);
    });
  });

  describe("the barber table's own branch", () => {
    beforeEach(() => service.initialize());

    it("follows the page's branch until the user picks one", () => {
      service.setBranch(3);
      expect(service.barberBranchId()).toBe(3);

      service.setBranch(5);
      expect(barberCalls.at(-1)).toMatchObject({ branchId: 5 });
    });

    it("keeps its own branch after the page's branch changes, and reloads only itself when picked", () => {
      service.setBranch(3);
      const reports = reportCalls.length;

      service.setBarberBranch(1);
      expect(barberCalls.at(-1)).toMatchObject({ branchId: 1 });
      expect(reportCalls).toHaveLength(reports); // the page's report is not touched

      service.setBranch(5);
      expect(reportCalls.at(-1)).toMatchObject({ branchId: 5 });
      expect(barberCalls.at(-1)).toMatchObject({ branchId: 1 });
    });

    it("can be every branch while the page has one (undefined, pinned)", () => {
      service.setBranch(3);
      service.setBarberBranch(undefined);
      service.setBranch(5);

      expect(barberCalls.at(-1)?.branchId).toBeUndefined();
    });
  });

  describe("failures and races", () => {
    it("flags an error for the report and for the barber table separately", () => {
      report = () => throwError(() => new Error("down"));
      service.initialize();
      expect(service.hasError()).toBe(true);
      expect(service.barbersError()).toBe(false);
      expect(service.barbersLoaded()).toBe(true);

      report = () => of(ok(data()));
      barbers = () => throwError(() => new Error("down"));
      service.reload();
      expect(service.hasError()).toBe(false);
      expect(service.barbersError()).toBe(true);
    });

    it("treats a status:false body as an error", () => {
      report = () => of({ ...ok(data()), status: false });

      service.initialize();

      expect(service.hasError()).toBe(true);
      expect(service.report()).toBeNull();
    });

    it("keeps the last report on screen when a later load fails", () => {
      service.initialize();
      report = () => throwError(() => new Error("down"));

      service.setBranch(3);

      expect(service.hasError()).toBe(true);
      expect(service.report()).not.toBeNull();
    });

    it("the newest request wins: a slow answer to an old filter is ignored", () => {
      const first = new Subject<ApiResponse<ReportData>>();
      const second = new Subject<ApiResponse<ReportData>>();
      report = () => (reportCalls.length === 1 ? first : second);
      service.initialize();
      service.setBranch(3);

      second.next(ok(data("2026-10-01", "2026-10-07")));
      second.complete();
      first.next(ok(data("1999-01-01", "1999-01-02")));
      first.complete();

      expect(service.report()?.period.from).toBe("2026-10-01");
      expect(service.loading()).toBe(false);
    });
  });

  describe("export", () => {
    beforeEach(() => service.initialize());

    it("sends the page's filters and the format, then saves the file under the name the API gave", () => {
      service.setBranch(3);
      service.setType(BookingType.Vip);

      service.export(ExportFormat.Pdf);

      expect(exportCalls.at(-1)).toEqual({
        period: ReportPeriod.Last30Days,
        branchId: 3,
        type: BookingType.Vip,
        format: ExportFormat.Pdf,
      });
      expect(saved).toEqual([{ name: "OdelSalon_Report_a_b.pdf", type: "" }]);
      expect(service.exporting()).toBeNull();
    });

    it("sends the barber table's branch only when it has one of its own", () => {
      service.setBranch(3);
      service.export(ExportFormat.Excel);
      expect(exportCalls.at(-1)?.barberBranchId).toBeUndefined();

      service.setBarberBranch(1);
      service.export(ExportFormat.Excel);
      expect(exportCalls.at(-1)?.barberBranchId).toBe(1);
    });

    it("sends the custom dates for a custom period", () => {
      service.setPeriod(ReportPeriod.Custom);
      service.setCustomRange("2026-10-01", "2026-10-18");

      service.export(ExportFormat.Excel);

      expect(exportCalls.at(-1)).toMatchObject({
        period: ReportPeriod.Custom,
        from: "2026-10-01",
        to: "2026-10-18",
      });
    });

    it("builds a name from the period when the header couldn't be read", () => {
      exported = () => of({ blob: new Blob(["x"]), filename: null });

      service.export(ExportFormat.Excel);
      service.export(ExportFormat.Pdf);

      expect(saved.map((s) => s.name)).toEqual([
        "OdelSalon_Report_2026-09-19_2026-10-18.xlsx",
        "OdelSalon_Report_2026-09-19_2026-10-18.pdf",
      ]);
    });

    it("does nothing while another export runs, or while the custom range is invalid", () => {
      const pending = new Subject<ExportedFile>();
      exported = () => pending;

      service.export(ExportFormat.Pdf);
      expect(service.exporting()).toBe(ExportFormat.Pdf);
      service.export(ExportFormat.Excel);
      expect(exportCalls).toHaveLength(1);

      pending.next({ blob: new Blob(["x"]), filename: "a.pdf" });
      pending.complete();
      service.setPeriod(ReportPeriod.Custom);
      service.export(ExportFormat.Excel);
      expect(exportCalls).toHaveLength(1);
    });

    it("saves nothing and frees the buttons when the export fails", () => {
      exported = () => throwError(() => new Error("404"));

      service.export(ExportFormat.Pdf);

      expect(saved).toEqual([]);
      expect(service.exporting()).toBeNull();
    });
  });
});
