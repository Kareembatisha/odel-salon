import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import {
  DataTableCardDirective,
  DataTableColumnDirective,
  DataTableComponent,
  SortDirection,
} from "@shared/components/data-table/data-table.component";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import {
  FilterOption,
  FilterSelectComponent,
} from "@shared/components/filter-select/filter-select.component";
import { FloatLabelInput } from "@shared/components/float-label-input/float-label-input";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import {
  SegmentOption,
  SegmentedComponent,
} from "@shared/components/segmented/segmented.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { BookingType, PaymentMethod } from "@modules/bookings/model/booking.model";
import { BranchesService } from "../../../branches/service/branches.service";
import { addDays, cairoToday } from "@shared/utils/salon-date.util";
import { PeakHoursComponent } from "../../components/peak-hours/peak-hours.component";
import { RevenueChartComponent } from "../../components/revenue-chart/revenue-chart.component";
import {
  ExportFormat,
  ReportItemType,
  ReportPeriod,
  ReportSummary,
  RevenueGranularity,
} from "../../model/report.model";
import { ReportsService } from "../../service/reports.service";
import { isGoodChange } from "../../utils/report-format.util";
import { Kpi, ShareRow } from "../../model/report-view.model";
import { count, dateLabel, money, percent, rating, signedPercent } from "@shared/utils/format.util";

/** Sorts a copy of `rows` by the active column (via its raw-value accessor); `null` keeps server order. */
function sortRows<T>(
  rows: T[],
  sort: { key: string; direction: SortDirection } | null,
  accessors: Record<string, (row: T) => string | number | null>,
): T[] {
  if (!sort) return rows;
  const accessor = accessors[sort.key];
  if (!accessor) return rows;
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = accessor(a);
    const bv = accessor(b);
    if (av === null) return bv === null ? 0 : 1;
    if (bv === null) return -1;
    return av < bv ? -sign : av > bv ? sign : 0;
  });
}

const PERIODS: ReadonlyArray<[ReportPeriod, string]> = [
  [ReportPeriod.Today, "TODAY"],
  [ReportPeriod.Last7Days, "LAST_7_DAYS"],
  [ReportPeriod.Last30Days, "LAST_30_DAYS"],
  [ReportPeriod.ThisYear, "THIS_YEAR"],
  [ReportPeriod.Custom, "CUSTOM"],
];
const TYPES: ReadonlyArray<[BookingType, string]> = [
  [BookingType.Regular, "REGULAR"],
  [BookingType.Vip, "VIP"],
  [BookingType.Home, "HOME"],
];
const PAYMENT_METHOD_KEYS: Record<PaymentMethod, string> = {
  [PaymentMethod.Card]: "BOOKINGS.PAYMENT_METHOD.CARD",
  [PaymentMethod.Wallet]: "BOOKINGS.PAYMENT_METHOD.WALLET",
  [PaymentMethod.Points]: "BOOKINGS.PAYMENT_METHOD.POINTS",
};
const ITEM_TYPE_KEYS: Record<ReportItemType, string> = {
  [ReportItemType.Service]: "REPORTS.ITEM_TYPE.SERVICE",
  [ReportItemType.Package]: "REPORTS.ITEM_TYPE.PACKAGE",
  [ReportItemType.Offer]: "REPORTS.ITEM_TYPE.OFFER",
};
const RANGE_ERROR_KEYS = {
  required: "REPORTS.VALIDATION.RANGE_REQUIRED",
  invalid: "REPORTS.VALIDATION.RANGE_INVALID",
  order: "REPORTS.VALIDATION.RANGE_ORDER",
  tooLong: "REPORTS.VALIDATION.RANGE_TOO_LONG",
} as const;

/**
 * Reports screen — the salon's figures for a period, in one page.
 *
 * Filters: branch (every branch by default), period (today, 7 / 30 days, this year, or a custom
 * range of up to 366 days) and booking type. Under them: the key figures with the change against
 * the previous period, the revenue chart, the booking types and most-booked lists, the peak-hours
 * heat map, the branch comparison and — with a branch picker of its own — the barber performance.
 * "Export Excel" / "Export PDF" download the same report with the filters on the page.
 *
 * Every figure that can be missing (no revenue before, no reviews) shows "—", never 0. The barber
 * table loads with its own call, so it can fail or be slow without blocking the rest.
 */
@Component({
  selector: "app-reports",
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslateModule,
    PageHeaderComponent,
    AppButtonComponent,
    AvatarComponent,
    DataTableComponent,
    DataTableColumnDirective,
    DataTableCardDirective,
    DetailsSectionComponent,
    FailedStateComponent,
    FilterSelectComponent,
    FloatLabelInput,
    SegmentedComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    RevenueChartComponent,
    PeakHoursComponent,
  ],
  templateUrl: "./reports.html",
  styleUrl: "./reports.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly reports = inject(ReportsService);
  private readonly branchesService = inject(BranchesService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly filters = this.reports.filters;
  protected readonly report = this.reports.report;
  protected readonly loading = this.reports.loading;
  protected readonly hasError = this.reports.hasError;
  protected readonly exporting = this.reports.exporting;
  protected readonly barbersLoading = this.reports.barbersLoading;
  protected readonly barbersError = this.reports.barbersError;
  protected readonly barbersLoaded = this.reports.barbersLoaded;
  protected readonly isCustom = computed(() => this.filters().period === ReportPeriod.Custom);
  protected readonly excelFormat = ExportFormat.Excel;
  protected readonly pdfFormat = ExportFormat.Pdf;

  // ── Custom range ─────────────────────────────────────
  protected readonly fromControl = new FormControl("", { nonNullable: true });
  protected readonly toControl = new FormControl("", { nonNullable: true });
  protected readonly today = cairoToday();
  protected readonly rangeError = computed(() => {
    const problem = this.reports.rangeProblem();
    return problem === "ok" ? "" : RANGE_ERROR_KEYS[problem];
  });

  // ── Filter options ───────────────────────────────────
  private readonly branchList = signal<Array<{ id: number; nameAr: string; nameEn: string }>>([]);

  protected readonly branchOptions = computed<FilterOption[]>(() => [
    { value: "", label: this.translate.instant("REPORTS.FILTER.ALL_BRANCHES") },
    ...this.branchList().map((b) => ({
      value: String(b.id),
      label: this.language.currentLang() === "ar" ? b.nameAr : b.nameEn,
    })),
  ]);

  protected readonly typeOptions = computed<FilterOption[]>(() => {
    this.language.currentLang(); // re-translate when the language changes
    return [
    { value: "", label: this.translate.instant("REPORTS.FILTER.ALL_TYPES") },
    ...TYPES.map(([value, key]) => ({
      value: String(value),
      label: this.translate.instant(`REPORTS.TYPE.${key}`),
    })),
    ];
  });

  protected readonly periodOptions = computed<SegmentOption[]>(() => {
    this.language.currentLang();
    return PERIODS.map(([value, key]) => ({
      value,
      label: this.translate.instant(`REPORTS.PERIOD.${key}`),
    }));
  });

  /** "Oct 12 – Oct 18, 2026 · compared with Oct 5 – Oct 11". */
  protected readonly periodCaption = computed(() => {
    const r = this.report()?.period;
    if (!r) return "";
    const lang = this.language.currentLang();
    const span = (a: string, b: string): string =>
      a === b ? dateLabel(a, lang) : `${dateLabel(a, lang, false)} – ${dateLabel(b, lang)}`;
    return this.translate.instant("REPORTS.PERIOD_CAPTION", {
      period: span(r.from, r.to),
      previous: span(r.previousFrom, r.previousTo),
    });
  });

  // ── Figures ──────────────────────────────────────────
  protected readonly kpis = computed<Kpi[]>(() => {
    const r = this.report();
    return r ? this.toKpis(r.summary, this.language.currentLang()) : [];
  });

  protected readonly chartTitleKey = computed(() =>
    this.report()?.revenue.granularity === RevenueGranularity.Monthly
      ? "REPORTS.REVENUE.TITLE_MONTHLY"
      : "REPORTS.REVENUE.TITLE_DAILY",
  );

  protected readonly typeRows = computed<ShareRow[]>(() => {
    const r = this.report();
    if (!r) return [];
    const lang = this.language.currentLang();
    return r.bookingTypes.map((t) => ({
      key: String(t.type),
      label: this.translate.instant(
        `REPORTS.TYPE.${TYPES.find(([v]) => v === t.type)?.[1] ?? "REGULAR"}`,
      ),
      badge: null,
      value: `${count(t.count, lang)} · ${percent(t.percent, lang)}`,
      width: t.percent,
    }));
  });

  protected readonly paymentMethodRows = computed<ShareRow[]>(() => {
    const r = this.report();
    if (!r) return [];
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    return r.paymentMethods.map((m) => ({
      key: String(m.method),
      label: this.translate.instant(PAYMENT_METHOD_KEYS[m.method]),
      badge: null,
      value: `${money(m.revenue, lang, currency)} · ${percent(m.percent, lang)}`,
      width: m.percent,
    }));
  });

  protected readonly mostBookedRows = computed<ShareRow[]>(() => {
    const r = this.report();
    if (!r) return [];
    const lang = this.language.currentLang();
    const max = Math.max(1, ...r.mostBooked.map((m) => m.count));
    return r.mostBooked.map((m) => ({
      key: `${m.itemType}-${m.id}`,
      label: lang === "ar" ? m.nameAr : m.nameEn,
      badge: this.translate.instant(ITEM_TYPE_KEYS[m.itemType]),
      value: count(m.count, lang),
      width: Math.round((m.count / max) * 100),
    }));
  });

  // ── Tables ───────────────────────────────────────────
  /** The column currently sorted, and its direction; `null` key = server order (unsorted). */
  protected readonly branchSort = signal<{ key: string; direction: SortDirection } | null>(null);
  protected readonly barberSort = signal<{ key: string; direction: SortDirection } | null>(null);

  protected onBranchSort(e: { key: string; direction: SortDirection }): void {
    this.branchSort.set(e);
  }

  protected onBarberSort(e: { key: string; direction: SortDirection }): void {
    this.barberSort.set(e);
  }

  private readonly unsortedBranchRows = computed(() => {
    const r = this.report();
    if (!r) return [];
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    const picked = this.filters().branchId;
    return r.branches.map((b) => ({
      id: b.branchId,
      name: lang === "ar" ? b.nameAr : b.nameEn,
      revenue: money(b.revenue, lang, currency),
      revenueValue: b.revenue,
      bookings: count(b.bookingsCount, lang),
      bookingsValue: b.bookingsCount,
      missedRate: b.missedRate === null ? "—" : percent(b.missedRate, lang),
      missedRateValue: b.missedRate,
      rating: b.averageRating === null ? "—" : rating(b.averageRating, lang),
      ratingValue: b.averageRating,
      selected: picked === b.branchId,
    }));
  });

  protected readonly branchRows = computed(() =>
    sortRows(this.unsortedBranchRows(), this.branchSort(), {
      name: (r) => r.name,
      revenue: (r) => r.revenueValue,
      bookings: (r) => r.bookingsValue,
      missed: (r) => r.missedRateValue,
      rating: (r) => r.ratingValue,
    }),
  );

  protected readonly barberBranchValue = computed(() => {
    const id = this.reports.barberBranchId();
    return id === undefined ? "" : String(id);
  });

  private readonly unsortedBarberRows = computed(() => {
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    return this.reports.barbers().map((b) => ({
      id: b.barberId,
      name: b.fullName,
      imageUrl: b.imageUrl,
      isActive: b.isActive,
      sessions: count(b.completedSessions, lang),
      sessionsValue: b.completedSessions,
      revenue: money(b.revenue, lang, currency),
      revenueValue: b.revenue,
      rating: b.averageRating === null ? "—" : rating(b.averageRating, lang),
      ratingValue: b.averageRating,
      reviews: count(b.reviewsCount, lang),
      noShows: count(b.noShows, lang),
      noShowsValue: b.noShows,
      homeVisits: count(b.homeVisits, lang),
      homeVisitsValue: b.homeVisits,
    }));
  });

  protected readonly barberRows = computed(() =>
    sortRows(this.unsortedBarberRows(), this.barberSort(), {
      name: (r) => r.name,
      sessions: (r) => r.sessionsValue,
      revenue: (r) => r.revenueValue,
      rating: (r) => r.ratingValue,
      noShows: (r) => r.noShowsValue,
      home: (r) => r.homeVisitsValue,
    }),
  );

  ngOnInit(): void {
    const branchId = Number(this.route.snapshot.queryParamMap.get("branchId"));
    this.reports.initialize(Number.isInteger(branchId) && branchId > 0 ? branchId : undefined);
    this.branchesService.loadOptions().subscribe((list) => this.branchList.set(list));

    // the custom dates, typed or picked
    const update = (): void => {
      if (this.isCustom())
        this.reports.setCustomRange(this.fromControl.value, this.toControl.value);
    };
    this.fromControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(update);
    this.toControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(update);
  }

  // ── Filters ──────────────────────────────────────────
  protected onBranch(value: string): void {
    this.reports.setBranch(value === "" ? undefined : Number(value));
  }

  protected onType(value: string): void {
    this.reports.setType(value === "" ? undefined : (Number(value) as BookingType));
  }

  protected onPeriod(value: string | number): void {
    const period = Number(value) as ReportPeriod;
    if (period === ReportPeriod.Custom && this.filters().period !== ReportPeriod.Custom) {
      // open the custom range on the last 30 days, so it is valid at once
      const to = cairoToday();
      this.fromControl.setValue(addDays(to, -29), { emitEvent: false });
      this.toControl.setValue(to, { emitEvent: false });
      this.reports.setPeriod(period);
      this.reports.setCustomRange(this.fromControl.value, this.toControl.value);
      return;
    }
    this.reports.setPeriod(period);
  }

  protected onBarberBranch(value: string): void {
    this.reports.setBarberBranch(value === "" ? undefined : Number(value));
  }

  // ── Actions ──────────────────────────────────────────
  protected exportAs(format: ExportFormat): void {
    this.reports.export(format);
  }

  protected reload(): void {
    this.reports.reload();
  }

  protected reloadBarbers(): void {
    this.reports.setBarberBranch(this.reports.barberBranchId());
  }

  // ── Mapping ──────────────────────────────────────────
  private toKpis(s: ReportSummary, lang: string): Kpi[] {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const currency = t("SERVICES.CURRENCY");
    const vs = (text: string): string => t("REPORTS.VS_PREVIOUS", { change: text });

    return [
      {
        id: "revenue",
        label: t("REPORTS.KPI.REVENUE"),
        icon: "pi pi-wallet",
        value: money(s.revenue, lang, currency),
        detail: null,
        change:
          s.revenueChangePercent === null ? null : vs(signedPercent(s.revenueChangePercent, lang)),
        good:
          s.revenueChangePercent === null || s.revenueChangePercent === 0
            ? null
            : isGoodChange(s.revenueChangePercent, true),
      },
      {
        id: "bookings",
        label: t("REPORTS.KPI.BOOKINGS"),
        icon: "pi pi-calendar",
        value: count(s.bookingsCount, lang),
        detail: t("REPORTS.KPI.BOOKINGS_DETAIL", {
          completed: count(s.completedCount, lang),
          cancelled: count(s.cancelledCount, lang),
          noShow: count(s.noShowCount, lang),
        }),
        change: null,
        good: null,
      },
      {
        id: "missed",
        label: t("REPORTS.KPI.MISSED_RATE"),
        icon: "pi pi-user-minus",
        value: s.missedRate === null ? "—" : percent(s.missedRate, lang),
        detail: null,
        // percentage points: a drop is an improvement
        change:
          s.missedRateChange === null
            ? null
            : vs(
                t("REPORTS.POINTS_CHANGE", {
                  value: signedPercent(s.missedRateChange, lang).replace("%", ""),
                }),
              ),
        good:
          s.missedRateChange === null || s.missedRateChange === 0
            ? null
            : isGoodChange(s.missedRateChange, false),
      },
      {
        id: "penalties",
        label: t("REPORTS.KPI.PENALTIES"),
        icon: "pi pi-ban",
        value: money(s.penaltiesTotal, lang, currency),
        detail: t("REPORTS.KPI.PENALTIES_DETAIL", { count: count(s.noShowCount, lang) }),
        change: null,
        good: null,
      },
      {
        id: "points",
        label: t("REPORTS.KPI.POINTS"),
        icon: "pi pi-star",
        value: t("REPORTS.KPI.POINTS_VALUE", { count: count(s.pointsUsed, lang) }),
        detail: t("REPORTS.KPI.POINTS_DETAIL", {
          discount: money(s.pointsDiscount, lang, currency),
          balance: count(s.customersPointsBalance, lang),
        }),
        change: null,
        good: null,
      },
      {
        id: "rating",
        label: t("REPORTS.KPI.RATING"),
        icon: "pi pi-thumbs-up",
        value:
          s.averageRating === null ? "—" : `${rating(s.averageRating, lang)} / ${count(5, lang)}`,
        detail:
          s.averageRating === null
            ? t("REPORTS.KPI.NO_REVIEWS")
            : t("REPORTS.KPI.REVIEWS", { count: count(s.reviewsCount, lang) }),
        change: null,
        good: null,
      },
    ];
  }
}
