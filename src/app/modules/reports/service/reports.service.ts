import { Injectable, computed, inject, signal } from "@angular/core";
import { Subscription, catchError, finalize, of } from "rxjs";

import { BookingType } from "@modules/bookings/model/booking.model";
import {
  BarberReportRow,
  ExportFormat,
  ReportData,
  ReportExportQuery,
  ReportPeriod,
  ReportQuery,
} from "../model/report.model";
import { REPORT_REPOSITORY } from "../repository/report.repository";
import { downloadBlob } from "../utils/report-download.util";
import { RangeProblem, validateCustomRange } from "../utils/report-range.util";

/** The filters on top of the page. Every one of them but the period is optional. */
export interface ReportFilters {
  /** Undefined = every branch. */
  branchId?: number;
  period: ReportPeriod;
  /** Custom period only (`yyyy-MM-dd`). */
  from: string;
  to: string;
  /** Booking type; undefined = every type. */
  type?: BookingType;
}

const DEFAULT_FILTERS: ReportFilters = { period: ReportPeriod.Last30Days, from: "", to: "" };

/**
 * ReportsService — state of the Reports screen: the filters, the report (everything but the barber
 * table), the barber table with its own branch picker, and the file export.
 *
 * Opens on the last 30 days, every branch, every type. Any filter change reloads both calls. A
 * Custom period only loads once its range is valid (both dates, `to` on or after `from`, at most 366
 * days) — until then `rangeProblem` says what is wrong. The barber table follows the page's branch
 * until the user picks one of its own (`barberBranchId`); after that it keeps theirs. The newest
 * request of each call wins, so a slow answer to an old filter never overwrites a newer one.
 *
 * The export sends the filters currently on the page (plus the barber table's branch when it
 * differs) and saves the file; its errors are explained by the error interceptor.
 */
@Injectable({ providedIn: "root" })
export class ReportsService {
  private readonly repository = inject(REPORT_REPOSITORY);

  private readonly _filters = signal<ReportFilters>({ ...DEFAULT_FILTERS });
  private readonly _report = signal<ReportData | null>(null);
  private readonly _loading = signal(false);
  private readonly _hasError = signal(false);

  private readonly _barberBranchId = signal<number | undefined>(undefined);
  private readonly _barberPinned = signal(false);
  private readonly _barbers = signal<BarberReportRow[]>([]);
  private readonly _barbersLoaded = signal(false);
  private readonly _barbersLoading = signal(false);
  private readonly _barbersError = signal(false);

  private readonly _exporting = signal<ExportFormat | null>(null);

  private reportRequest?: Subscription;
  private barberRequest?: Subscription;
  private reportRequestId = 0;
  private barberRequestId = 0;

  readonly filters = this._filters.asReadonly();
  readonly report = this._report.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly hasError = this._hasError.asReadonly();
  /** The barber table's branch (undefined = every branch). */
  readonly barberBranchId = this._barberBranchId.asReadonly();
  readonly barbers = this._barbers.asReadonly();
  readonly barbersLoaded = this._barbersLoaded.asReadonly();
  readonly barbersLoading = this._barbersLoading.asReadonly();
  readonly barbersError = this._barbersError.asReadonly();
  /** The format being exported, or null. */
  readonly exporting = this._exporting.asReadonly();

  /** What is wrong with the custom range (`ok` for every other period). */
  readonly rangeProblem = computed<RangeProblem>(() => {
    const f = this._filters();
    return f.period === ReportPeriod.Custom ? validateCustomRange(f.from, f.to) : "ok";
  });

  /** The filters as the API wants them (no custom dates unless Custom). */
  readonly query = computed<ReportQuery>(() =>
    this.toQuery(this._filters(), this._filters().branchId),
  );

  // ----------------------------------------------------------
  // Commands
  // ----------------------------------------------------------

  /** Open the screen on the defaults and load both calls. */
  initialize(branchId?: number): void {
    this._filters.set({ ...DEFAULT_FILTERS, branchId });
    this._barberBranchId.set(branchId);
    this._barberPinned.set(false);
    this._report.set(null);
    this._barbers.set([]);
    this._barbersLoaded.set(false);
    this._hasError.set(false);
    this._barbersError.set(false);
    this.reload();
  }

  /** Both calls again with the current filters. */
  reload(): void {
    this.loadReport();
    this.loadBarbers();
  }

  setBranch(branchId: number | undefined): void {
    this._filters.update((f) => ({ ...f, branchId }));
    // The barber table follows the page's branch until it has its own.
    if (!this._barberPinned()) this._barberBranchId.set(branchId);
    this.reloadIfReady();
  }

  setType(type: BookingType | undefined): void {
    this._filters.update((f) => ({ ...f, type }));
    this.reloadIfReady();
  }

  setPeriod(period: ReportPeriod): void {
    if (period === this._filters().period) return;
    this._filters.update((f) => ({ ...f, period }));
    this.reloadIfReady();
  }

  /** Set the custom dates; loads once the range is valid. */
  setCustomRange(from: string, to: string): void {
    this._filters.update((f) => ({ ...f, from, to }));
    this.reloadIfReady();
  }

  /** The barber table's own branch (undefined = every branch). It stays after the page's branch changes. */
  setBarberBranch(branchId: number | undefined): void {
    this._barberBranchId.set(branchId);
    this._barberPinned.set(true);
    if (this.rangeProblem() === "ok") this.loadBarbers();
  }

  /**
   * Download the report as a file with the filters on the page. Resolves when it was saved (or
   * failed — the interceptor already said why). One export at a time.
   */
  export(format: ExportFormat): void {
    if (this._exporting() !== null || this.rangeProblem() !== "ok") return;

    const filters = this._filters();
    const query: ReportExportQuery = {
      ...this.query(),
      format,
      // only when the barber table has a branch of its own
      ...(this._barberBranchId() !== filters.branchId && this._barberBranchId() !== undefined
        ? { barberBranchId: this._barberBranchId() }
        : {}),
    };

    this._exporting.set(format);
    this.repository
      .exportReport(query)
      .pipe(
        catchError(() => of(null)),
        finalize(() => this._exporting.set(null)),
      )
      .subscribe((file) => {
        if (!file) return;
        downloadBlob(file.blob, file.filename ?? this.fallbackName(format));
      });
  }

  // ----------------------------------------------------------
  // Internals
  // ----------------------------------------------------------

  private reloadIfReady(): void {
    if (this.rangeProblem() === "ok") this.reload();
  }

  private loadReport(): void {
    const id = ++this.reportRequestId;

    this.reportRequest?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.reportRequest = this.repository
      .getReport(this.toQuery(this._filters(), this._filters().branchId))
      .pipe(
        catchError(() => {
          if (id === this.reportRequestId) this._hasError.set(true);
          return of(null);
        }),
        finalize(() => {
          if (id === this.reportRequestId) this._loading.set(false);
        }),
      )
      .subscribe((res) => {
        if (id !== this.reportRequestId || !res) return;
        if (!res.status || !res.data) {
          this._hasError.set(true);
          return;
        }
        this._report.set(res.data);
      });
  }

  private loadBarbers(): void {
    const id = ++this.barberRequestId;

    this.barberRequest?.unsubscribe();
    this._barbersLoading.set(true);
    this._barbersError.set(false);
    this.barberRequest = this.repository
      .getBarberReport(this.toQuery(this._filters(), this._barberBranchId()))
      .pipe(
        catchError(() => {
          if (id === this.barberRequestId) this._barbersError.set(true);
          return of(null);
        }),
        finalize(() => {
          if (id === this.barberRequestId) this._barbersLoading.set(false);
        }),
      )
      .subscribe((res) => {
        if (id !== this.barberRequestId || !res) return;
        if (!res.status) {
          this._barbersError.set(true);
          return;
        }
        this._barbers.set(res.data ?? []);
        this._barbersLoaded.set(true);
      });
  }

  /** A query for the API: the custom dates only for Custom. */
  private toQuery(f: ReportFilters, branchId: number | undefined): ReportQuery {
    return {
      period: f.period,
      branchId,
      type: f.type,
      ...(f.period === ReportPeriod.Custom ? { from: f.from.trim(), to: f.to.trim() } : {}),
    };
  }

  /** The name the backend uses (`OdelSalon_Report_<from>_<to>.pdf`), when the header can't be read. */
  private fallbackName(format: ExportFormat): string {
    const range = this._report()?.period;
    const dates = range ? `_${range.from}_${range.to}` : "";
    return `OdelSalon_Report${dates}.${format === ExportFormat.Pdf ? "pdf" : "xlsx"}`;
  }
}
