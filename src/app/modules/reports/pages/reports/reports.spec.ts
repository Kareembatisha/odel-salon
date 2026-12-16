import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, Subject, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageService } from "@core/services/language.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { BranchListItem } from "../../../branches/model/branch.model";
import { BRANCH_REPOSITORY } from "../../../branches/repository/branch.repository";
import { addDays, cairoToday } from "@shared/utils/salon-date.util";
import {
  BarberReportRow,
  ExportFormat,
  ExportedFile,
  ReportData,
  ReportExportQuery,
  ReportItemType,
  ReportPeriod,
  ReportQuery,
  RevenueGranularity,
} from "../../model/report.model";
import { REPORT_REPOSITORY } from "../../repository/report.repository";
import { ReportsPage } from "./reports";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

function branch(id: number): BranchListItem {
  return {
    id,
    nameAr: `فرع ${id}`,
    nameEn: `Branch ${id}`,
    address: "x",
    phone: "+201001102194",
    allowsRegular: true,
    allowsVip: true,
    allowsHome: false,
    isVisible: true,
    barbersCount: 1,
    regularChairsCount: 1,
    vipChairsCount: 1,
  };
}

function reportData(over: Partial<ReportData["summary"]> = {}): ReportData {
  return {
    period: {
      from: "2026-10-12",
      to: "2026-10-18",
      previousFrom: "2026-10-05",
      previousTo: "2026-10-11",
    },
    summary: {
      revenue: 52300,
      revenueChangePercent: 9,
      bookingsCount: 281,
      completedCount: 258,
      cancelledCount: 9,
      noShowCount: 13,
      missedRate: 4.8,
      missedRateChange: -0.4,
      penaltiesTotal: 520,
      pointsUsed: 5600,
      pointsDiscount: 560,
      customersPointsBalance: 61300,
      averageRating: 4.8,
      reviewsCount: 51,
      ...over,
    },
    revenue: {
      granularity: RevenueGranularity.Daily,
      bars: [
        { date: "2026-10-12", revenue: 7350, isClosed: false },
        { date: "2026-10-15", revenue: 11550, isClosed: false },
        { date: "2026-10-16", revenue: 0, isClosed: true },
      ],
      best: { date: "2026-10-15", revenue: 11550, isClosed: false },
      busiestDays: [4, 6],
      closedDays: [5],
    },
    bookingTypes: [
      { type: 0, count: 174, percent: 61.9 },
      { type: 1, count: 82, percent: 29.2 },
      { type: 2, count: 25, percent: 8.9 },
    ],
    paymentMethods: [
      { method: 0, revenue: 23535, percent: 45, bookingsCount: 126 },
      { method: 1, revenue: 11506, percent: 22, bookingsCount: 62 },
      { method: 3, revenue: 12029, percent: 23, bookingsCount: 65 },
      { method: 2, revenue: 5230, percent: 10, bookingsCount: 28 },
    ],
    mostBooked: [
      {
        itemType: ReportItemType.Service,
        id: 3,
        nameAr: "ع",
        nameEn: "Haircut + Beard trim",
        count: 98,
      },
      {
        itemType: ReportItemType.Package,
        id: 2,
        nameAr: "ع",
        nameEn: "Classic Groom package",
        count: 29,
      },
    ],
    peakHours: {
      hours: [19, 20, 21],
      days: [{ dayOfWeek: 4, counts: [13, 14, 10] }],
      maxCount: 14,
      busiestDay: 4,
      peakFromHour: 19,
      peakToHour: 21,
    },
    branches: [
      {
        branchId: 1,
        nameAr: "ن",
        nameEn: "Nasr City",
        revenue: 22100,
        bookingsCount: 118,
        missedRate: 4.8,
        averageRating: 4.8,
      },
      {
        branchId: 3,
        nameAr: "ز",
        nameEn: "Sheikh Zayed",
        revenue: 12850,
        bookingsCount: 70,
        missedRate: null,
        averageRating: null,
      },
    ],
  };
}

const barber = (id: number, over: Partial<BarberReportRow> = {}): BarberReportRow => ({
  barberId: id,
  fullName: `Barber ${id}`,
  imageUrl: null,
  isActive: true,
  completedSessions: 96,
  revenue: 22140,
  averageRating: 4.9,
  reviewsCount: 41,
  noShows: 4,
  homeVisits: 18,
  ...over,
});

/** The few texts the assertions read (everything else shows its key). */
const TRANSLATIONS = {
  REPORTS: {
    VS_PREVIOUS: "{{change}} vs previous period",
    POINTS_CHANGE: "{{value}} pt",
    KPI: { POINTS_VALUE: "{{count}} pts", POINTS_DETAIL: "{{discount}} off · {{balance}} held" },
  },
};

class FakeReportRepository {
  reportCalls: ReportQuery[] = [];
  barberCalls: ReportQuery[] = [];
  exportCalls: ReportExportQuery[] = [];
  report$ = new Subject<ApiResponse<ReportData>>();
  barbers$ = new Subject<ApiResponse<BarberReportRow[]>>();
  exportResult: () => Observable<ExportedFile> = () =>
    of({ blob: new Blob(["x"]), filename: "r.pdf" });

  getReport(q: ReportQuery) {
    this.reportCalls.push(q);
    this.report$ = new Subject();
    return this.report$;
  }
  getBarberReport(q: ReportQuery) {
    this.barberCalls.push(q);
    this.barbers$ = new Subject();
    return this.barbers$;
  }
  exportReport(q: ReportExportQuery) {
    this.exportCalls.push(q);
    return this.exportResult();
  }
}

describe("ReportsPage", () => {
  let repo: FakeReportRepository;
  let fixture: ComponentFixture<ReportsPage>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => (el().textContent ?? "").replace(/\s+/g, " ");
  const kpis = () => Array.from(el().querySelectorAll<HTMLElement>("li.kpi"));
  const segment = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>("app-segmented button")).find((b) =>
      (b.textContent ?? "").includes(label),
    )!;
  const select = (i: number) =>
    el().querySelectorAll<HTMLSelectElement>("app-filter-select select")[i];
  const pick = (i: number, value: string) => {
    const s = select(i);
    s.value = value;
    s.dispatchEvent(new Event("change"));
  };
  const exportButton = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>(".exports button")).find((b) =>
      (b.textContent ?? "").includes(label),
    )!;
  const dateInput = (name: string) =>
    el().querySelector<HTMLInputElement>(`app-float-label-input[label="${name}"] input`)!;

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function setup(
    data: ReportData = reportData(),
    barbers: BarberReportRow[] = [barber(4), barber(9, { isActive: false })],
  ) {
    repo = new FakeReportRepository();
    TestBed.configureTestingModule({
      imports: [ReportsPage, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        provideRouter([]),
        { provide: REPORT_REPOSITORY, useValue: repo },
        {
          provide: BRANCH_REPOSITORY,
          useValue: { getBranches: () => of({ ...ok([branch(1), branch(3)]), meta: null }) },
        },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", TRANSLATIONS);
    translate.use("en");
    fixture = TestBed.createComponent(ReportsPage);
    await settle();
    repo.report$.next(ok(data));
    repo.report$.complete();
    repo.barbers$.next(ok(barbers));
    repo.barbers$.complete();
    await settle();
  }

  beforeEach(() => {
    Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe("loading", () => {
    it("asks for the last 30 days, every branch and type, and shows skeletons meanwhile", async () => {
      repo = new FakeReportRepository();
      TestBed.configureTestingModule({
        imports: [ReportsPage, TranslateModule.forRoot()],
        providers: [
          provideRouter([]),
          { provide: REPORT_REPOSITORY, useValue: repo },
          {
            provide: BRANCH_REPOSITORY,
            useValue: { getBranches: () => of({ ...ok([branch(1)]), meta: null }) },
          },
        ],
      });
      TestBed.inject(TranslateService).use("en");
      fixture = TestBed.createComponent(ReportsPage);
      await settle();

      expect(repo.reportCalls).toEqual([
        { period: ReportPeriod.Last30Days, branchId: undefined, type: undefined },
      ]);
      expect(repo.barberCalls).toHaveLength(1);
      expect(el().querySelectorAll(".sk-card").length).toBeGreaterThan(0);
    });

    it("offers a retry when the report fails", async () => {
      repo = new FakeReportRepository();
      TestBed.configureTestingModule({
        imports: [ReportsPage, TranslateModule.forRoot()],
        providers: [
          provideRouter([]),
          { provide: REPORT_REPOSITORY, useValue: repo },
          {
            provide: BRANCH_REPOSITORY,
            useValue: { getBranches: () => of({ ...ok([]), meta: null }) },
          },
        ],
      });
      fixture = TestBed.createComponent(ReportsPage);
      await settle();
      repo.report$.error(new Error("down"));
      await settle();

      expect(el().querySelector("app-failed-state")).not.toBeNull();
    });
  });

  describe("the key figures", () => {
    it("shows the six figures", async () => {
      await setup();
      const all = text();

      expect(kpis()).toHaveLength(6);
      expect(all).toContain("52,300");
      expect(all).toContain("281");
      expect(all).toContain("4.8%");
      expect(all).toContain("520");
      expect(all).toContain("5,600");
      expect(all).toContain("61,300");
      expect(all).toContain("4.8 / 5");
    });

    it('writes the figures with the language\'s digits in Arabic (including the "/ 5")', async () => {
      await setup();
      TestBed.inject(LanguageService).setLang("ar");
      fixture.detectChanges();

      const values = Array.from(el().querySelectorAll(".kpi__value")).map(
        (v) => v.textContent ?? "",
      );
      expect(values).toHaveLength(6);
      for (const value of values) expect(value).not.toMatch(/[0-9]/);
      expect(values.join(" ")).toContain("٤٫٨ / ٥");
    });

    it("colours the change: more revenue is good, a lower missed rate is good", async () => {
      await setup();
      const change = (i: number) => kpis()[i].querySelector(".kpi__change")!;

      expect(change(0).classList).toContain("kpi__change--good");
      expect(change(0).textContent).toContain("+9.0%");
      expect(change(2).classList).toContain("kpi__change--good"); // −0.4 pt
    });

    it("colours a worse change red: revenue down, missed rate up", async () => {
      await setup(reportData({ revenueChangePercent: -12.5, missedRateChange: 1.2 }));
      const change = (i: number) => kpis()[i].querySelector(".kpi__change")!;

      expect(change(0).classList).toContain("kpi__change--bad");
      expect(change(0).textContent).toContain("−12.5%");
      expect(change(2).classList).toContain("kpi__change--bad");
    });

    it("shows '—' and no change when there is nothing to compare, never a 0", async () => {
      await setup(
        reportData({
          revenueChangePercent: null,
          missedRate: null,
          missedRateChange: null,
          averageRating: null,
          reviewsCount: 0,
        }),
      );

      expect(kpis()[0].querySelector(".kpi__change")).toBeNull();
      expect(kpis()[2].querySelector(".kpi__value")!.textContent).toBe("—");
      expect(kpis()[2].querySelector(".kpi__change")).toBeNull();
      expect(kpis()[5].querySelector(".kpi__value")!.textContent).toBe("—");
      expect(kpis()[5].textContent).toContain("REPORTS.KPI.NO_REVIEWS");
    });

    it("says what period it covers and what it is compared with", async () => {
      await setup();

      expect(el().querySelector(".filters__caption")!.textContent).toContain(
        "REPORTS.PERIOD_CAPTION",
      );
    });
  });

  describe("the sections", () => {
    it("lists the three booking types with counts and percents", async () => {
      await setup();
      const rows = Array.from(
        el().querySelectorAll(".pair app-details-section:first-child .share"),
      );

      expect(rows).toHaveLength(3);
      expect(rows[0].textContent).toContain("174");
      expect(rows[0].textContent).toContain("61.9%");
    });

    it("lists the most booked lines with what kind each is", async () => {
      await setup();
      const rows = Array.from(el().querySelectorAll(".pair app-details-section:last-child .share"));

      expect(rows).toHaveLength(2);
      expect(rows[0].textContent).toContain("Haircut + Beard trim");
      expect(rows[0].textContent).toContain("REPORTS.ITEM_TYPE.SERVICE");
      expect(rows[1].textContent).toContain("REPORTS.ITEM_TYPE.PACKAGE");
    });

    it("draws the revenue chart and the peak-hours grid", async () => {
      await setup();

      expect(el().querySelectorAll("app-revenue-chart .bar")).toHaveLength(3);
      expect(el().querySelectorAll("app-peak-hours tbody tr")).toHaveLength(1);
    });

    it("compares the branches, '—' where a branch has no rate, and marks the picked one", async () => {
      await setup();
      pick(0, "1");
      await settle();
      repo.report$.next(ok(reportData()));
      repo.report$.complete();
      await settle();
      const branchRows = Array.from(el().querySelectorAll("tbody tr")).filter((r) =>
        /Nasr City|Sheikh Zayed/.test(r.textContent ?? ""),
      );

      expect(branchRows).toHaveLength(2);
      expect(branchRows[1].textContent).toContain("—");
      expect(branchRows[0].querySelector(".picked")).not.toBeNull();
      expect(branchRows[1].querySelector(".picked")).toBeNull();
    });

    it("shows the barbers, with a Suspended badge on one who is no longer active", async () => {
      await setup();
      const text = el().textContent ?? "";

      expect(text).toContain("Barber 4");
      expect(text).toContain("Barber 9");
      expect(text).toContain("REPORTS.BARBERS.SUSPENDED");
    });

    it("shows '—' for a barber without reviews", async () => {
      await setup(reportData(), [barber(4, { averageRating: null, reviewsCount: 0 })]);

      const row = Array.from(el().querySelectorAll("tbody tr")).find((r) =>
        r.textContent?.includes("Barber 4"),
      )!;
      expect(row.textContent).toContain("—");
    });
  });

  describe("filters", () => {
    it("filters by branch and by booking type — both calls reload", async () => {
      await setup();

      pick(0, "3");
      await settle();
      expect(repo.reportCalls.at(-1)).toMatchObject({ branchId: 3 });
      expect(repo.barberCalls.at(-1)).toMatchObject({ branchId: 3 });

      pick(1, "0");
      await settle();
      expect(repo.reportCalls.at(-1)).toMatchObject({ branchId: 3, type: 0 });
    });

    it("switches the period", async () => {
      await setup();

      segment("REPORTS.PERIOD.LAST_7_DAYS").click();
      await settle();

      expect(repo.reportCalls.at(-1)).toMatchObject({ period: ReportPeriod.Last7Days });
      expect(el().querySelector("app-float-label-input")).toBeNull(); // no date inputs
    });

    it("a custom period opens on the last 30 days, valid at once, with the two date inputs", async () => {
      await setup();
      const today = cairoToday();

      segment("REPORTS.PERIOD.CUSTOM").click();
      await settle();

      expect(dateInput("REPORTS.FILTER.FROM").value).toBe(addDays(today, -29));
      expect(dateInput("REPORTS.FILTER.TO").value).toBe(today);
      expect(repo.reportCalls.at(-1)).toMatchObject({
        period: ReportPeriod.Custom,
        from: addDays(today, -29),
        to: today,
      });
    });

    it("holds the request and explains when the custom range is wrong", async () => {
      await setup();
      segment("REPORTS.PERIOD.CUSTOM").click();
      await settle();
      const wrongEnd = addDays(cairoToday(), -40);

      const to = dateInput("REPORTS.FILTER.TO");
      to.value = wrongEnd;
      to.dispatchEvent(new Event("input"));
      to.dispatchEvent(new Event("blur"));
      await settle();

      expect(repo.reportCalls.some((c) => c.to === wrongEnd)).toBe(false);
      expect(text()).toContain("REPORTS.VALIDATION.RANGE_ORDER");
    });
  });

  describe("the barber table's own branch", () => {
    it("reloads only the barber table, and the page keeps its own branch", async () => {
      await setup();
      pick(0, "3");
      await settle();
      const reports = repo.reportCalls.length;

      const picker = el().querySelector<HTMLSelectElement>(".barber-filter select")!;
      picker.value = "1";
      picker.dispatchEvent(new Event("change"));
      await settle();

      expect(repo.barberCalls.at(-1)).toMatchObject({ branchId: 1 });
      expect(repo.reportCalls).toHaveLength(reports);
    });

    it("fails on its own: the rest of the page stays, with a retry for the table", async () => {
      repo = new FakeReportRepository();
      TestBed.configureTestingModule({
        imports: [ReportsPage, TranslateModule.forRoot()],
        providers: [
          provideRouter([]),
          { provide: REPORT_REPOSITORY, useValue: repo },
          {
            provide: BRANCH_REPOSITORY,
            useValue: { getBranches: () => of({ ...ok([branch(1)]), meta: null }) },
          },
        ],
      });
      TestBed.inject(TranslateService).use("en");
      fixture = TestBed.createComponent(ReportsPage);
      await settle();
      repo.report$.next(ok(reportData()));
      repo.barbers$.error(new Error("down"));
      await settle();

      expect(kpis()).toHaveLength(6);
      expect(el().querySelector("app-failed-state")).not.toBeNull();
    });
  });

  describe("export", () => {
    it("exports Excel and PDF with the filters on the page", async () => {
      await setup();
      pick(0, "3");
      await settle();

      exportButton("REPORTS.EXPORT_PDF").click();
      await settle();
      exportButton("REPORTS.EXPORT_EXCEL").click();
      await settle();

      expect(repo.exportCalls.map((c) => [c.format, c.branchId])).toEqual([
        [ExportFormat.Pdf, 3],
        [ExportFormat.Excel, 3],
      ]);
    });

    it("disables both buttons while a file is being made", async () => {
      await setup();
      const pending = new Subject<ExportedFile>();
      repo.exportResult = () => pending;

      exportButton("REPORTS.EXPORT_PDF").click();
      await settle();

      expect(exportButton("REPORTS.EXPORT_PDF").disabled).toBe(true);
      expect(exportButton("REPORTS.EXPORT_EXCEL").disabled).toBe(true);

      pending.next({ blob: new Blob(["x"]), filename: "r.pdf" });
      pending.complete();
      await settle();
      expect(exportButton("REPORTS.EXPORT_EXCEL").disabled).toBe(false);
    });

    it("is disabled while the custom range is wrong", async () => {
      await setup();
      segment("REPORTS.PERIOD.CUSTOM").click();
      await settle();
      const from = dateInput("REPORTS.FILTER.FROM");
      from.value = "";
      from.dispatchEvent(new Event("input"));
      await settle();

      expect(exportButton("REPORTS.EXPORT_PDF").disabled).toBe(true);
    });

    it("frees the buttons when the export fails", async () => {
      await setup();
      repo.exportResult = () => throwError(() => new Error("404"));

      exportButton("REPORTS.EXPORT_EXCEL").click();
      await settle();

      expect(exportButton("REPORTS.EXPORT_EXCEL").disabled).toBe(false);
    });
  });
});
