import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  NgZone,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NgTemplateOutlet } from "@angular/common";
import { Params, RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { interval } from "rxjs";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import {
  FilterOption,
  FilterSelectComponent,
} from "@shared/components/filter-select/filter-select.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import {
  StatusBadgeComponent,
  StatusBadgeVariant,
} from "@shared/components/status-badge/status-badge.component";
import { AuthService } from "../../../auth/service/auth.service";
import { BranchesService } from "../../../branches/service/branches.service";
import { localizedName } from "../../../barbers/utils/barber-labels.util";
import { formatOfferDate } from "../../../offers/utils/offer-dates.util";
import {
  count,
  hourLabel,
  money,
  percent,
  rating,
  signedPercent,
} from "../../../reports/utils/report-format.util";
import { HoursChartComponent } from "../../components/hours-chart/hours-chart.component";
import {
  OverviewBarberStatus,
  OverviewBookingStatus,
  OverviewBookingType,
  OverviewChairType,
  OverviewInSession,
  OverviewNext,
} from "../../model/overview.model";
import { DashboardService } from "../../service/dashboard.service";
import { salonTime } from "../../utils/overview-time.util";

/** How often the page reads the overview again (the contract suggests about a minute). */
const REFRESH_MS = 60_000;

/** A link into another page, with the filters that make it show what the figure counts. */
interface Link {
  path: string;
  query: Params;
}

interface TypeTag {
  label: string;
  variant: StatusBadgeVariant;
}

interface AttentionItem {
  id: string;
  icon: string;
  tone: "danger" | "warning" | "info" | "neutral";
  title: string;
  sub: string;
  count: number;
  link: Link | null;
}

interface SessionVm {
  id: number;
  number: string;
  customer: string;
  items: string;
  tag: TypeTag | null;
  started: string;
  ends: string;
  address: string | null;
  link: Link | null;
}

interface NextVm {
  id: number;
  number: string;
  customer: string;
  items: string;
  tag: TypeTag | null;
  time: string;
  price: string;
  address: string | null;
  isLate: boolean;
  pending: boolean;
  canStart: boolean;
  link: Link | null;
}

interface BoardRow {
  id: number;
  name: string;
  /** `null` for a barber the response only mentions on a booking (no status to show). */
  status: { label: string; variant: StatusBadgeVariant } | null;
  sessions: SessionVm[];
  upcoming: NextVm[];
}

interface Segment {
  key: "done" | "inSession" | "left" | "missed";
  label: string;
  count: number;
  countText: string;
  /** Share of the bar, in percent. */
  width: number;
  link: Link | null;
}

/**
 * Overview (`/main/overview`) — today's picture of ONE branch, read from `GET /overview`.
 *
 * Ordered by what the person needs: what is waiting for them (attention strip), what is happening
 * now (a board with one row per barber: session in progress, next booking, Start / End), how today
 * is going (revenue, sessions bar, a few health figures, capacity) and the day's rhythm (bookings
 * by hour). Every figure is a field of the response; a missing one shows "—" rather than 0. Times
 * are salon-local and shown as sent. Refreshes itself every minute.
 */
@Component({
  selector: "app-overview",
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    TranslateModule,
    PageHeaderComponent,
    FilterSelectComponent,
    StatusBadgeComponent,
    AppButtonComponent,
    EmptyStateComponent,
    FailedStateComponent,
    SkeletonComponent,
    HoursChartComponent,
  ],
  templateUrl: "./overview.html",
  styleUrl: "./overview.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  private readonly dashboard = inject(DashboardService);
  private readonly branchesService = inject(BranchesService);
  private readonly auth = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);

  protected readonly overview = this.dashboard.overview;
  protected readonly loading = this.dashboard.loading;
  protected readonly hasError = this.dashboard.hasError;
  protected readonly busyIds = this.dashboard.busyIds;
  protected readonly branchId = this.dashboard.branchId;

  private readonly branches = signal<Array<{ id: number; nameAr: string; nameEn: string }>>([]);
  protected readonly branchesLoading = signal(true);
  protected readonly skeletons = [1, 2, 3, 4];

  protected readonly canManage = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Booking.Manage),
  );

  protected readonly branchOptions = computed<FilterOption[]>(() =>
    this.branches().map((b) => ({
      value: String(b.id),
      label: localizedName(b, this.language.currentLang()),
    })),
  );
  protected readonly noBranches = computed(
    () => !this.branchesLoading() && this.branches().length === 0,
  );
  /** First read of a branch: nothing to show yet. Refreshes keep the page in place. */
  protected readonly showSkeleton = computed(
    () =>
      this.branchesLoading() || (!this.overview() && !this.hasError() && this.branchId() !== null),
  );

  constructor() {
    this.branchesService.loadOptions().subscribe((list) => {
      this.branches.set(list);
      this.branchesLoading.set(false);
      // Keep the branch picked earlier in this session; otherwise the first one.
      const current = this.dashboard.branchId();
      const first = list.find((b) => b.id === current) ?? list[0];
      if (first) this.dashboard.selectBranch(first.id);
    });

    // The timer lives outside Angular's zone (it would keep the app "unstable" forever) and
    // steps back in only for the read itself. A hidden tab doesn't read.
    this.zone.runOutsideAngular(() =>
      interval(REFRESH_MS)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          if (typeof document === "undefined" || !document.hidden) {
            this.zone.run(() => this.dashboard.reload());
          }
        }),
    );
  }

  protected onBranch(value: string): void {
    if (value !== "") this.dashboard.selectBranch(Number(value));
  }

  protected reload(): void {
    this.dashboard.reload();
  }

  /**
   * A link to `path` for the shown branch (`?branchId=`) plus the filters of that page. `null` when
   * the user may not open the page — a figure never points somewhere that would refuse them.
   */
  private link(permission: string, path: string, filters: Params = {}): Link | null {
    const o = this.overview();
    if (!o || !this.auth.hasPermission(permission as never)) return null;
    return { path, query: { branchId: o.branch.id, ...filters } };
  }

  private bookingLink(id: number): Link | null {
    return this.auth.hasPermission(PERMISSIONS.Booking.View)
      ? { path: `/main/bookings/${id}`, query: {} }
      : null;
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  // ── Header ───────────────────────────────────────────
  protected readonly dateLabel = computed(() => {
    const o = this.overview();
    return o
      ? this.t("OVERVIEW.TODAY_DATE", {
          date: formatOfferDate(o.date, this.language.currentLang()),
        })
      : "";
  });
  protected readonly updatedLabel = computed(() => {
    const o = this.overview();
    const time = o ? salonTime(o.generatedAt, this.language.currentLang()) : "";
    return time ? this.t("OVERVIEW.UPDATED", { time }) : "";
  });

  /** Today's working hours as the API gives them; "Closed today" when it gives none. */
  protected readonly hoursBadge = computed(() => {
    const hours = this.overview()?.hours;
    if (!hours) return null;
    const lang = this.language.currentLang();
    const at = (time: string | null): string => salonTime(time ? `2000-01-01T${time}` : null, lang);
    const from = at(hours.openTime);
    const to = at(hours.closeTime);
    return from && to
      ? { label: this.t("OVERVIEW.HEADER.HOURS", { from, to }), open: true }
      : { label: this.t("OVERVIEW.HEADER.CLOSED"), open: false };
  });

  // ── 1 · Needs attention ──────────────────────────────
  protected readonly attention = computed<AttentionItem[]>(() => {
    const o = this.overview();
    if (!o) return [];
    const lang = this.language.currentLang();
    const currency = this.t("SERVICES.CURRENCY");
    const n = o.needsAction;
    const BOOKING = PERMISSIONS.Booking.View;

    const pay: string[] = [
      this.t("OVERVIEW.ACTION.PAYMENTS_WAITING", { count: count(n.paymentReviews.count, lang) }),
    ];
    if (n.paymentReviews.lateCount > 0) {
      pay.push(this.t("OVERVIEW.METRIC.LATE", { count: count(n.paymentReviews.lateCount, lang) }));
    }
    if (n.paymentReviews.oldestWaitingMinutes !== null) {
      pay.push(
        this.t("OVERVIEW.METRIC.OLDEST", {
          minutes: count(n.paymentReviews.oldestWaitingMinutes, lang),
        }),
      );
    }

    const visit: string[] = [];
    if (n.homeVisits.next) {
      visit.push(
        this.t("OVERVIEW.ACTION.NEXT_AT", { time: salonTime(n.homeVisits.next.startAt, lang) }),
      );
    } else {
      visit.push(this.t("OVERVIEW.METRIC.NO_MORE_VISITS"));
    }

    return [
      {
        id: "paymentReviews",
        icon: "pi pi-credit-card",
        tone:
          n.paymentReviews.lateCount > 0
            ? "danger"
            : n.paymentReviews.count > 0
              ? "warning"
              : "neutral",
        title: this.t("OVERVIEW.METRIC.PAYMENT_REVIEWS"),
        sub: pay.join(" · "),
        count: n.paymentReviews.count,
        countText: count(n.paymentReviews.count, lang),
        link: this.link(BOOKING, "/main/bookings/payment-reviews"),
      },
      {
        id: "refunds",
        icon: "pi pi-replay",
        tone: n.refunds.count > 0 ? "warning" : "neutral",
        title: this.t("OVERVIEW.METRIC.REFUNDS"),
        sub: this.t("OVERVIEW.ACTION.REFUNDS_TO_SEND", {
          count: count(n.refunds.count, lang),
          amount: money(n.refunds.amount, lang, currency),
        }),
        count: n.refunds.count,
        countText: count(n.refunds.count, lang),
        link: this.link(BOOKING, "/main/bookings", { refundStatus: 0 }),
      },
      {
        id: "lowRatings",
        icon: "pi pi-star",
        tone: n.lowRatings.count > 0 ? "warning" : "neutral",
        title: this.t("OVERVIEW.METRIC.LOW_RATINGS", { days: count(n.lowRatings.days, lang) }),
        sub: this.t("OVERVIEW.ACTION.NEW_LOW", { count: count(n.lowRatings.count, lang) }),
        count: n.lowRatings.count,
        countText: count(n.lowRatings.count, lang),
        link: this.link(PERMISSIONS.Review.View, "/main/reviews", { lowRatingOnly: true }),
      },
      {
        id: "homeVisits",
        icon: "pi pi-home",
        tone: "info",
        title: this.t("OVERVIEW.METRIC.HOME_VISITS"),
        sub: visit.join(" · "),
        count: n.homeVisits.count,
        countText: count(n.homeVisits.count, lang),
        link: this.link(BOOKING, "/main/bookings", { tab: 1, type: 2 }),
      },
    ];
  });

  /** Payment reviews, refunds and low ratings are all at 0: nothing is waiting for the team. */
  protected readonly allClear = computed(() => {
    const n = this.overview()?.needsAction;
    return !!n && n.paymentReviews.count === 0 && n.refunds.count === 0 && n.lowRatings.count === 0;
  });

  // ── 2 · Right now: one row per barber ────────────────
  private typeTag(type: OverviewBookingType): TypeTag | null {
    if (type === OverviewBookingType.Vip)
      return { label: this.t("OVERVIEW.TYPE.VIP"), variant: "vip" };
    if (type === OverviewBookingType.Home)
      return { label: this.t("OVERVIEW.TYPE.HOME"), variant: "info" };
    return null;
  }

  private itemsText(items: Array<{ nameAr: string; nameEn: string }>): string {
    const lang = this.language.currentLang();
    return items.map((i) => localizedName(i, lang)).join(" + ");
  }

  private toSession(s: OverviewInSession): SessionVm {
    const lang = this.language.currentLang();
    const started = salonTime(s.startedAt ?? s.startAt, lang);
    const ends = salonTime(s.expectedEndAt, lang);
    return {
      id: s.bookingId,
      number: s.bookingNumber,
      customer: s.customerName,
      items: this.itemsText(s.items),
      tag: this.typeTag(s.type),
      started: started ? this.t("OVERVIEW.LIVE.STARTED", { time: started }) : "",
      ends: ends ? this.t("OVERVIEW.LIVE.ENDS_ABOUT", { time: ends }) : "",
      address: s.homeAddress,
      link: this.bookingLink(s.bookingId),
    };
  }

  private toNext(b: OverviewNext): NextVm {
    const lang = this.language.currentLang();
    return {
      id: b.bookingId,
      number: b.bookingNumber,
      customer: b.customerName,
      items: this.itemsText(b.items),
      tag: this.typeTag(b.type),
      time: salonTime(b.startAt, lang),
      price: money(b.totalPrice, lang, this.t("SERVICES.CURRENCY")),
      address: b.homeAddress,
      isLate: b.isLate,
      pending: b.status === OverviewBookingStatus.PendingReview,
      canStart: b.canStart,
      link: this.bookingLink(b.bookingId),
    };
  }

  private statusOf(status: OverviewBarberStatus): { label: string; variant: StatusBadgeVariant } {
    const map: Record<OverviewBarberStatus, [string, StatusBadgeVariant]> = {
      [OverviewBarberStatus.InSession]: ["OVERVIEW.BARBER.IN_SESSION", "success"],
      [OverviewBarberStatus.HomeVisit]: ["OVERVIEW.BARBER.HOME_VISIT", "warning"],
      [OverviewBarberStatus.Available]: ["OVERVIEW.BARBER.AVAILABLE", "info"],
      [OverviewBarberStatus.Off]: ["OVERVIEW.BARBER.OFF_SHORT", "neutral"],
    };
    const [key, variant] = map[status] ?? map[OverviewBarberStatus.Off];
    return { label: this.t(key), variant };
  }

  /**
   * The board: the response's barbers in the order it sends them (in session, home visit,
   * available, off), each with the sessions and bookings that carry their `barberId`. A barber who
   * is off with nothing booked folds into one line. A booking whose barber isn't in the list still
   * gets a row, so no booking from the response is ever hidden.
   */
  protected readonly board = computed(() => {
    const o = this.overview();
    if (!o) return { rows: [] as BoardRow[], off: [] as string[] };

    const rows: BoardRow[] = o.barbers.items.map((b) => ({
      id: b.barberId,
      name: b.fullName,
      status: this.statusOf(b.status),
      sessions: o.inSession.filter((s) => s.barberId === b.barberId).map((s) => this.toSession(s)),
      upcoming: o.next.filter((n) => n.barberId === b.barberId).map((n) => this.toNext(n)),
    }));

    const known = new Set(o.barbers.items.map((b) => b.barberId));
    const strays = new Map<number, string>();
    for (const x of [...o.inSession, ...o.next]) {
      if (!known.has(x.barberId)) strays.set(x.barberId, x.barberName);
    }
    for (const [id, name] of strays) {
      rows.push({
        id,
        name,
        status: null,
        sessions: o.inSession.filter((s) => s.barberId === id).map((s) => this.toSession(s)),
        upcoming: o.next.filter((n) => n.barberId === id).map((n) => this.toNext(n)),
      });
    }

    const idle = (r: BoardRow): boolean =>
      r.status?.variant === "neutral" && !r.sessions.length && !r.upcoming.length;
    return {
      rows: rows.filter((r) => !idle(r)),
      off: rows.filter(idle).map((r) => r.name),
    };
  });

  protected readonly offLine = computed(() => {
    const names = this.board().off;
    return names.length
      ? this.t("OVERVIEW.BOARD.OFF_LINE", {
          names: names.join(this.language.currentLang() === "ar" ? "، " : ", "),
        })
      : "";
  });

  protected isBusy(id: number): boolean {
    return this.busyIds().includes(id);
  }

  protected start(id: number): void {
    this.dashboard.startSession(id).subscribe();
  }

  protected end(id: number): void {
    this.dashboard.endSession(id).subscribe();
  }

  // ── 3 · Today ────────────────────────────────────────
  protected readonly revenue = computed(() => {
    const s = this.overview()?.summary;
    if (!s) return null;
    const lang = this.language.currentLang();
    const currency = this.t("SERVICES.CURRENCY");
    const change = s.revenueChangePercent;
    return {
      value: money(s.revenue, lang, currency),
      // `null` = nothing last week: no percentage, never 0%.
      trend: change === null ? "" : signedPercent(change, lang),
      direction: change === null || change === 0 ? "flat" : change > 0 ? "up" : "down",
      hint:
        change === null
          ? this.t("OVERVIEW.KPI.NO_LAST_WEEK")
          : this.t("OVERVIEW.KPI.VS_LAST_WEEK", {
              amount: money(s.revenueLastWeek, lang, currency),
            }),
      link: this.link(PERMISSIONS.Report.View, "/main/reports"),
    };
  });

  /** The sessions bar: done / in session / waiting / missed, sized by the response's own counts. */
  protected readonly sessions = computed(() => {
    const s = this.overview()?.summary;
    if (!s) return null;
    const lang = this.language.currentLang();
    const todayWith = (status: number): Link | null =>
      this.link(PERMISSIONS.Booking.View, "/main/bookings", { tab: 1, status });
    const sum = s.doneCount + s.inSessionCount + s.leftCount + s.missedCount;
    const seg = (
      key: Segment["key"],
      label: string,
      n: number,
      link: Link | null = null,
    ): Segment => ({
      key,
      label: this.t(label),
      count: n,
      countText: count(n, lang),
      width: sum > 0 ? (n / sum) * 100 : 0,
      link,
    });

    return {
      total: count(s.sessionsCount, lang),
      totalLink: this.link(PERMISSIONS.Booking.View, "/main/bookings", { tab: 1 }),
      hasAny: sum > 0,
      segments: [
        seg("done", "OVERVIEW.SESSIONS.DONE", s.doneCount, todayWith(4)),
        seg("inSession", "OVERVIEW.SESSIONS.IN_SESSION", s.inSessionCount),
        seg("left", "OVERVIEW.SESSIONS.LEFT", s.leftCount),
        seg("missed", "OVERVIEW.SESSIONS.MISSED", s.missedCount, todayWith(5)),
      ],
    };
  });

  /** Three glance figures: missed rate, rating, reviews. A figure the API couldn't work out is "—". */
  protected readonly health = computed(() => {
    const s = this.overview()?.summary;
    if (!s) return [];
    const lang = this.language.currentLang();
    const dash = this.t("OVERVIEW.UNAVAILABLE");
    const change = s.weekMissedRateChange;
    const reports = this.link(PERMISSIONS.Report.View, "/main/reports");
    const reviews = this.link(PERMISSIONS.Review.View, "/main/reviews");

    return [
      {
        id: "missedRate",
        label: this.t("OVERVIEW.METRIC.MISSED_RATE"),
        value: s.weekMissedRate === null ? dash : percent(s.weekMissedRate, lang),
        hint:
          change === null
            ? ""
            : this.t("OVERVIEW.METRIC.PP_CHANGE", { value: signedValue(change, lang) }),
        link: reports,
      },
      {
        id: "rating",
        label: this.t("OVERVIEW.METRIC.AVG_RATING"),
        value:
          s.averageRating === null ? dash : `${rating(s.averageRating, lang)} / ${count(5, lang)}`,
        hint: "",
        link: reviews,
      },
      {
        id: "reviews",
        label: this.t("OVERVIEW.TODAY.REVIEWS"),
        value: count(s.reviewsCount, lang),
        hint: "",
        link: reviews,
      },
    ];
  });

  protected readonly capacity = computed(() => {
    const o = this.overview();
    if (!o) return null;
    const lang = this.language.currentLang();
    const pct = (part: number, total: number): number =>
      total > 0 ? Math.min(100, (part / total) * 100) : 0;
    const total = o.chairs.reduce((n, c) => n + c.total, 0);
    const busy = o.chairs.reduce((n, c) => n + c.busy, 0);

    return {
      chairsLink: this.link(PERMISSIONS.Chair.View, "/main/chairs"),
      barbersLink: this.link(PERMISSIONS.Barber.Attendance, "/main/barbers/attendance"),
      chairs: {
        busy: count(busy, lang),
        total: count(total, lang),
        percent: pct(busy, total),
        types: o.chairs.map((c) => ({
          label: this.t(
            c.type === OverviewChairType.Vip
              ? "OVERVIEW.CAPACITY.VIP_CHAIRS"
              : "OVERVIEW.CAPACITY.REGULAR_CHAIRS",
          ),
          value: `${count(c.busy, lang)} / ${count(c.total, lang)}`,
        })),
      },
      barbers: {
        present: count(o.barbers.presentCount, lang),
        total: count(o.barbers.totalCount, lang),
        percent: pct(o.barbers.presentCount, o.barbers.totalCount),
      },
    };
  });

  // ── 4 · Today's rhythm ───────────────────────────────
  protected readonly hourItems = computed(() => this.overview()?.hours.items ?? []);

  protected readonly peakText = computed(() => {
    const hours = this.overview()?.hours;
    if (!hours || hours.peakHour === null || hours.peakCount === null) return "";
    const lang = this.language.currentLang();
    return this.t("OVERVIEW.HOURS.PEAK", {
      hour: hourLabel(hours.peakHour, lang),
      count: count(hours.peakCount, lang),
    });
  });

  protected readonly viewAllBookings = computed(() =>
    this.link(PERMISSIONS.Booking.View, "/main/bookings", { tab: 1 }),
  );
}

/** "+1.1" / "−0.4" — a point change with its sign, the minus a real minus. */
function signedValue(value: number, lang: string): string {
  const abs = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${abs}`;
}
