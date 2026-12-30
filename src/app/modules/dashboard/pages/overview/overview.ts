import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { DOCUMENT, NgTemplateOutlet } from "@angular/common";
import { ActivatedRoute, Params, Router, RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { filter, fromEvent, map, merge } from "rxjs";

import {
  NotificationCreatedEvent,
  NotificationType,
} from "@modules/notifications/model/notification.model";
import { NOTIFICATION_HUB } from "@modules/notifications/service/notification-hub";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { CountUpDirective } from "@shared/directives/count-up.directive";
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
import { localizedName } from "@shared/utils/localized-name.util";
import { formatSalonDate } from "@shared/utils/salon-date.util";
import { defaultBranch, readLastBranch, writeLastBranch } from "@shared/utils/branch-choice.util";

import { HoursChartComponent } from "../../components/hours-chart/hours-chart.component";
import {
  OverviewBarberStatus,
  OverviewBookingType,
  OverviewChairType,
  OverviewInSession,
  OverviewNext,
} from "../../model/overview.model";
import { DashboardService } from "../../service/dashboard.service";
import { salonTime } from "../../utils/overview-time.util";
import {
  AttentionItem,
  BoardRow,
  Link,
  NextVm,
  Segment,
  SessionVm,
  TypeTag,
} from "../../model/overview-view.model";
import { signedValue } from "../../utils/overview-format.util";
import { count, hourLabel, money, percent, rating, signedPercent } from "@shared/utils/format.util";

/** Shown instead of a real amount while "hide money" is on. Not a number, so odlCountUp leaves it as-is. */
const MONEY_MASK = "•••";
const MONEY_HIDDEN_KEY = "odl.overview.hideMoney";
/** "Start session" opens this long before the booked time. */
const START_WINDOW_MS = 15 * 60_000;

/** The alerts that change what this page shows. */
const OVERVIEW_ALERTS: ReadonlySet<NotificationType> = new Set([
  NotificationType.NewBooking,
  NotificationType.BookingCancelledByCustomer,
  NotificationType.CardRefundFailed,
]);

/** The Start / End the person pressed, waiting for them to confirm it. */
interface PendingSession {
  action: "start" | "end";
  id: number;
  number: string;
  customer: string;
}

/**
 * Overview (`/main/overview`) — today's picture of ONE branch, read from `GET /overview`.
 *
 * Ordered by what the person needs: what is waiting for them (attention strip), what is happening
 * now (a board with one row per barber: session in progress, next booking, Start / End), how today
 * is going (revenue, sessions bar, a few health figures, capacity) and the day's rhythm (bookings
 * by hour). Every figure is a field of the response; a missing one shows "—" rather than 0. Times
 * are salon-local and shown as sent. It reads again on a booking alert of the shown branch, after
 * the live feed reconnects and when the tab comes back; the reload button does it on demand.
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
    CountUpDirective,
    ConfirmModalComponent,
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
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly hub = inject(NOTIFICATION_HUB);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly overview = this.dashboard.overview;
  protected readonly loading = this.dashboard.loading;
  protected readonly hasError = this.dashboard.hasError;
  protected readonly busyIds = this.dashboard.busyIds;
  protected readonly branchId = this.dashboard.branchId;

  private readonly branches = signal<
    Array<{ id: number; nameAr: string; nameEn: string; isVisible?: boolean }>
  >([]);
  protected readonly branchesLoading = signal(true);
  protected readonly skeletons = [1, 2, 3, 4];

  /** Masks revenue and booking prices on screen — a glance-privacy toggle, kept per device. */
  protected readonly moneyHidden = signal(this.readMoneyHidden());

  protected toggleMoneyHidden(): void {
    this.moneyHidden.update((v) => !v);
    this.writeMoneyHidden(this.moneyHidden());
  }

  private readMoneyHidden(): boolean {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(MONEY_HIDDEN_KEY) === "1";
  }

  private writeMoneyHidden(value: boolean): void {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(MONEY_HIDDEN_KEY, value ? "1" : "0");
  }

  /** `money()`, unless the figure is currently masked. */
  private moneyText(value: number, lang: string, currency: string): string {
    return this.moneyHidden() ? MONEY_MASK : money(value, lang, currency);
  }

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
      // The first of these that still exists: the branch the address asks for, the one picked
      // last on this device (here or on another page), the one shown earlier; else the default.
      const wanted = [
        Number(this.route.snapshot.queryParamMap.get("branchId")),
        readLastBranch(),
        this.dashboard.branchId(),
      ];
      const found = wanted.map((id) => list.find((b) => b.id === id)).find((b) => !!b);
      const branch = found ?? defaultBranch(list);
      if (branch) this.dashboard.selectBranch(branch.id);
    });
    this.stayCurrent();
  }

  /** Refresh when something happened that this page may not have seen. */
  private stayCurrent(): void {
    merge(
      this.hub.notificationCreated$.pipe(filter((event) => this.concernsBranch(event))),
      this.hub.reconnected$,
      fromEvent(this.document, "visibilitychange").pipe(
        filter(() => this.document.visibilityState === "visible"),
        map(() => undefined),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
  }

  private concernsBranch(event: NotificationCreatedEvent): boolean {
    if (!OVERVIEW_ALERTS.has(event.type)) return false;
    return event.branchId === null || event.branchId === this.branchId();
  }

  protected onBranch(value: string): void {
    if (value === "") return;
    this.dashboard.selectBranch(Number(value));
    writeLastBranch(Number(value));
    // A branch in the address would win over this choice on the next reload.
    if (this.route.snapshot.queryParamMap.has("branchId")) {
      void this.router.navigate([], {
        queryParams: { branchId: null },
        queryParamsHandling: "merge",
        replaceUrl: true,
      });
    }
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
          date: formatSalonDate(o.date, this.language.currentLang()),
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
        id: "cardRefundIssues",
        icon: "pi pi-credit-card",
        tone: n.cardRefundIssues.count > 0 ? "danger" : "neutral",
        title: this.t("OVERVIEW.METRIC.CARD_REFUND_ISSUES"),
        sub: this.t("OVERVIEW.ACTION.CARD_REFUNDS_TO_SEND", {
          count: count(n.cardRefundIssues.count, lang),
          amount: this.moneyText(n.cardRefundIssues.amount, lang, currency),
        }),
        count: n.cardRefundIssues.count,
        countText: count(n.cardRefundIssues.count, lang),
        link: this.link(BOOKING, "/main/bookings/card-refunds"),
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

  /** Failed refunds and low ratings are both at 0: nothing is waiting for the team. */
  protected readonly allClear = computed(() => {
    const n = this.overview()?.needsAction;
    return !!n && n.cardRefundIssues.count === 0 && n.lowRatings.count === 0;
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
      price: this.moneyText(b.totalPrice, lang, this.t("SERVICES.CURRENCY")),
      address: b.homeAddress,
      isLate: b.isLate,
      canStart: b.canStart,
      readiness: this.readiness(b),
      link: this.bookingLink(b.bookingId),
    };
  }

  /** Why Start is off, when it is only too early: the time it opens. */
  private readiness(b: OverviewNext): string {
    if (b.canStart) return this.t("OVERVIEW.LIVE.READY");
    // Salon wall-clock strings: read both as UTC so the browser's zone stays out of it.
    const at = (value: string): number => Date.parse(`${value.slice(0, 19)}Z`);
    const opens = at(b.startAt) - START_WINDOW_MS;
    const now = this.overview()?.generatedAt;
    if (b.isLate || !now || !(at(now) < opens)) return this.t("OVERVIEW.LIVE.NOT_READY");
    return this.t("OVERVIEW.LIVE.STARTS_FROM", {
      time: salonTime(new Date(opens).toISOString(), this.language.currentLang()),
    });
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

  protected readonly pending = signal<PendingSession | null>(null);

  protected ask(
    action: PendingSession["action"],
    job: { id: number; number: string; customer: string },
  ): void {
    this.pending.set({ action, id: job.id, number: job.number, customer: job.customer });
  }

  protected confirmSession(): void {
    const p = this.pending();
    if (!p) return;
    const request =
      p.action === "start" ? this.dashboard.startSession(p.id) : this.dashboard.endSession(p.id);
    request.subscribe(() => this.pending.set(null));
  }

  protected sessionMessage(): string {
    const p = this.pending();
    if (!p) return "";
    const key = p.action === "start" ? "START_MESSAGE" : "END_MESSAGE";
    return this.t(`BOOKINGS.DETAILS.${key}`, { number: p.number, name: p.customer });
  }

  // ── 3 · Today ────────────────────────────────────────
  protected readonly revenue = computed(() => {
    const s = this.overview()?.summary;
    if (!s) return null;
    const lang = this.language.currentLang();
    const currency = this.t("SERVICES.CURRENCY");
    const change = s.revenueChangePercent;
    return {
      value: this.moneyText(s.revenue, lang, currency),
      // `null` = nothing last week: no percentage, never 0%.
      trend: change === null ? "" : signedPercent(change, lang),
      direction: change === null || change === 0 ? "flat" : change > 0 ? "up" : "down",
      hint:
        change === null
          ? this.t("OVERVIEW.KPI.NO_LAST_WEEK")
          : this.t("OVERVIEW.KPI.VS_LAST_WEEK", {
              amount: this.moneyText(s.revenueLastWeek, lang, currency),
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
      barbersLink: this.link(PERMISSIONS.Barber.Schedule, "/main/barbers/schedule"),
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
