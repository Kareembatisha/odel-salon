import { DOCUMENT } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { filter, fromEvent, map, merge } from "rxjs";
import { localDigits } from "@core/i18n/localized-digits.parser";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { CouponsService } from "@modules/coupons/service/coupons.service";
import {
  NotificationCreatedEvent,
  NotificationType,
} from "@modules/notifications/model/notification.model";
import { NOTIFICATION_HUB } from "@modules/notifications/service/notification-hub";
import { AuthService } from "../../../auth/service/auth.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import {
  DataTableColumnDirective,
  DataTableCardDirective,
  DataTableComponent,
} from "@shared/components/data-table/data-table.component";
import { DateFilterComponent } from "@shared/components/date-filter/date-filter.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import {
  FilterOption,
  FilterSelectComponent,
} from "@shared/components/filter-select/filter-select.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { SearchInputComponent } from "@shared/components/search-input/search-input.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { TabItem, TabsComponent } from "@shared/components/tabs/tabs.component";
import { localizedName } from "@shared/utils/localized-name.util";

import {
  BookingListItem,
  BookingStatus,
  BookingTab,
  BookingType,
  PaymentMethod,
} from "../../model/booking.model";
import { BookingsService } from "../../service/bookings.service";
import { formatBookingDate, formatBookingTime } from "@shared/utils/booking-dates.util";
import {
  BOOKING_STATUSES,
  BOOKING_TYPES,
  PAYMENT_METHODS,
  bookingItemsLabel,
  bookingStatusKey,
  bookingStatusVariant,
  bookingTypeKey,
  bookingTypeVariant,
  isPointsPayment,
  paymentMethodIcon,
  paymentMethodKey,
} from "../../utils/booking-labels.util";
import { BookingRow, BookingsPreset } from "../../model/booking-view.model";
import { formatPrice } from "@shared/utils/price.util";
import { toWesternDigits } from "@shared/utils/digits.util";

/** The one panel the tabs control (`aria-controls` / `aria-labelledby`). */
const PANEL_ID = "bookings-panel";

/** The live alerts that change what this list shows. */
const BOOKING_ALERTS: ReadonlySet<NotificationType> = new Set([
  NotificationType.NewBooking,
  NotificationType.BookingCancelledByCustomer,
  NotificationType.CardRefundFailed,
]);

/** Empty-list copy of the tabs that have their own. */
const EMPTY_KEYS: Partial<Record<BookingTab, string>> = {
  [BookingTab.Today]: "EMPTY_TODAY",
  [BookingTab.Upcoming]: "EMPTY_UPCOMING",
  [BookingTab.Past]: "EMPTY_PAST",
};

/** The booking details pages: coming back from one keeps the list as it was left. */
const DETAILS_URL = /^\/main\/bookings\/\d+/;

/** `BOOKINGS.TAB.*` key of each tab, in display order. */
const TABS: ReadonlyArray<[BookingTab, string]> = [
  [BookingTab.All, "BOOKINGS.TAB.ALL"],
  [BookingTab.Today, "BOOKINGS.TAB.TODAY"],
  [BookingTab.Upcoming, "BOOKINGS.TAB.UPCOMING"],
  [BookingTab.Past, "BOOKINGS.TAB.PAST"],
];

/**
 * BookingsList — the bookings of ONE branch (the first one by default) with period tabs
 * (All / Today / Upcoming / Past), filters, search and paging.
 *
 * The "Today" tab carries the branch's count; it comes from the backend and ignores the other
 * filters, so it stays put while the user filters.
 *
 * Read-only: a row opens the details page, where the booking's actions (End session, Missed,
 * Cancel, Change barber) live. The booking number is a real link too, so keyboard and screen-reader
 * users can open it.
 *
 * `?customerId=` (the "All bookings" link of the customer profile) shows ONE customer's bookings in
 * every branch: the branch and barber filters give way to a chip that leaves that view.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-bookings-list",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    PageHeaderComponent,
    TabsComponent,
    SearchInputComponent,
    FilterSelectComponent,
    DateFilterComponent,
    DataTableComponent,
    DataTableColumnDirective,
    DataTableCardDirective,
    StatusBadgeComponent,
    EmptyStateComponent,
    FailedStateComponent,
    AppButtonComponent,
  ],
  templateUrl: "./bookings-list.html",
  styleUrl: "./bookings-list.scss",
})
export class BookingsList implements OnInit {
  protected readonly digits = localDigits;
  private readonly service = inject(BookingsService);
  private readonly router = inject(Router);
  /** Read while the page is being created: the navigation is over by the first render. */
  private readonly fromDetails = DETAILS_URL.test(
    this.router.currentNavigation()?.previousNavigation?.finalUrl?.toString() ?? "",
  );
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly auth = inject(AuthService);
  private readonly coupons = inject(CouponsService);
  private readonly hub = inject(NOTIFICATION_HUB);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly panelId = PANEL_ID;

  protected readonly rows = this.service.bookings;
  protected readonly meta = this.service.meta;
  protected readonly query = this.service.query;
  protected readonly tab = this.service.tab;
  protected readonly loading = this.service.loading;
  protected readonly hasError = this.service.hasError;
  protected readonly branchId = this.service.branchId;
  protected readonly noBranches = this.service.noBranches;
  protected readonly counters = this.service.counters;
  protected readonly customerId = this.service.customerId;
  protected readonly couponId = this.service.couponId;

  /** One customer's or one coupon's bookings (every branch): no branch / barber filter then. */
  protected readonly scoped = computed(
    () => this.customerId() !== undefined || this.couponId() !== undefined,
  );

  /** The coupon's code for the chip; `#id` until it is known, or when the user can't view coupons. */
  private readonly couponCode = signal<string | null>(null);
  protected readonly couponLabel = computed(() => {
    const id = this.couponId();
    return id === undefined ? "" : (this.couponCode() ?? `#${id}`);
  });

  /** The customer being shown: the name on the first row, or `#id` until a row arrives. */
  protected readonly customerLabel = computed(() => {
    const id = this.customerId();
    if (id === undefined) return "";
    return this.rows()[0]?.customer.fullName ?? `#${id}`;
  });

  /** The table shows its skeleton while the branches or the first page are on their way. */
  protected readonly busy = computed(() => this.loading() || this.service.branchesLoading());

  /** The end date the user typed was before the start date (it was not applied). */
  protected readonly rangeError = signal(false);

  protected readonly tabs = computed<TabItem[]>(() => {
    this.language.currentLang();
    const counters = this.counters();
    return TABS.map(([value, key]) => ({
      value: String(value),
      label: this.translate.instant(key),
      // Only "Today" has a count in the contract; zeros are never shown before a response.
      count: value === BookingTab.Today && counters ? counters.todayCount : null,
    }));
  });

  /** No "all branches" option: the counters and the list belong to exactly one branch. */
  protected readonly branchOptions = computed<FilterOption[]>(() => {
    const lang = this.language.currentLang();
    return this.service
      .branches()
      .map((b) => ({ value: String(b.id), label: localizedName(b, lang) }));
  });

  protected readonly barberOptions = computed<FilterOption[]>(() => {
    this.language.currentLang();
    return [
      { value: "", label: this.translate.instant("BOOKINGS.FILTER.ALL_BARBERS") },
      ...this.service.barbers().map((b) => ({ value: String(b.id), label: b.fullName })),
    ];
  });

  protected readonly typeOptions = computed<FilterOption[]>(() => {
    this.language.currentLang();
    return [
      { value: "", label: this.translate.instant("BOOKINGS.FILTER.ALL_TYPES") },
      ...BOOKING_TYPES.map((t) => ({
        value: String(t),
        label: this.translate.instant(bookingTypeKey(t)),
      })),
    ];
  });

  protected readonly paymentMethodOptions = computed<FilterOption[]>(() => {
    this.language.currentLang();
    return [
      { value: "", label: this.translate.instant("BOOKINGS.FILTER.ALL_PAYMENT_METHODS") },
      ...PAYMENT_METHODS.map((m) => ({
        value: String(m),
        label: this.translate.instant(paymentMethodKey(m)),
      })),
    ];
  });

  protected readonly statusOptions = computed<FilterOption[]>(() => {
    this.language.currentLang();
    return [
      { value: "", label: this.translate.instant("BOOKINGS.FILTER.ALL_STATUSES") },
      ...BOOKING_STATUSES.map((s) => ({
        value: String(s),
        label: this.translate.instant(bookingStatusKey(s)),
      })),
    ];
  });

  /** Selected values of the selects, as strings (`""` = all). */
  protected readonly barberValue = computed(() => this.valueOf(this.query().barberId));
  protected readonly typeValue = computed(() => this.valueOf(this.query().type));
  protected readonly statusValue = computed(() => this.valueOf(this.query().statuses?.[0]));

  protected readonly paymentMethodValue = computed(() =>
    this.valueOf(this.query().paymentMethods?.[0]),
  );

  /** Barber, type, payment method and date range sit behind "More filters" — branch/search/status cover most days. */
  protected readonly moreFiltersOpen = signal(false);
  protected readonly moreFiltersActiveCount = computed(() => {
    const q = this.query();
    let n = 0;
    if (q.barberId !== undefined) n++;
    if (q.type !== undefined) n++;
    if (q.paymentMethods?.length) n++;
    if (q.dateFrom || q.dateTo) n++;
    return n;
  });

  protected toggleMoreFilters(): void {
    this.moreFiltersOpen.update((open) => !open);
  }

  /** A filter or search is active → an empty result means "no matches" (a quiet tab is not one). */
  protected readonly isFiltered = computed(() => {
    const q = this.query();
    return (
      !!q.search ||
      q.barberId !== undefined ||
      q.type !== undefined ||
      !!q.statuses?.length ||
      !!q.dateFrom ||
      !!q.dateTo ||
      !!q.paymentMethods?.length
    );
  });

  /** `BOOKINGS.*` key stem of the empty list: no matches, or a tab with nothing in it. */
  protected readonly emptyKey = computed(() => {
    if (this.isFiltered()) return "NO_RESULTS";
    return EMPTY_KEYS[this.tab()] ?? "EMPTY";
  });

  protected readonly tableRows = computed<BookingRow[]>(() => {
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    return this.rows().map((b) => this.toRow(b, lang, currency));
  });

  /**
   * Screen-reader summary of what the list now shows, spoken (politely) after every load: a tab,
   * filter or branch change otherwise swaps the rows in silence. Empty while loading, so the next
   * result is announced as a change even when the text is the same.
   */
  protected readonly announcement = computed(() => {
    const meta = this.meta();
    if (this.loading() || this.hasError() || meta === null) return "";
    this.language.currentLang();
    return this.translate.instant(
      meta.totalCount === 0 ? "BOOKINGS.RESULTS_NONE" : "BOOKINGS.RESULTS",
      { count: this.rows().length, total: meta.totalCount },
    );
  });

  ngOnInit(): void {
    this.rangeError.set(false);

    const positive = (key: string): number | undefined => {
      const n = Number(this.route.snapshot.queryParamMap.get(key));
      return Number.isInteger(n) && n > 0 ? n : undefined;
    };
    this.service.initialize(
      positive("customerId"),
      positive("couponId"),
      this.presetFromUrl(),
      this.fromDetails,
    );
    this.moreFiltersOpen.set(this.moreFiltersActiveCount() > 0);
    this.loadCouponCode(this.couponId());
    this.stayCurrent();
  }

  /** Refresh when something happened that this page may not have seen. */
  private stayCurrent(): void {
    merge(
      this.hub.notificationCreated$.pipe(filter((event) => this.concernsList(event))),
      this.hub.reconnected$,
      fromEvent(this.document, "visibilitychange").pipe(
        filter(() => this.document.visibilityState === "visible"),
        map(() => undefined),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.service.refresh());
  }

  /** A booking alert of the shown branch; a customer's or coupon's list spans every branch. */
  private concernsList(event: NotificationCreatedEvent): boolean {
    if (!BOOKING_ALERTS.has(event.type)) return false;
    return this.scoped() || event.branchId === null || event.branchId === this.branchId();
  }

  /**
   * Filters a link can ask for: `?branchId=1&tab=1&status=4&type=2` — read only as
   * far as they are valid enum values, anything else is ignored.
   */
  private presetFromUrl(): BookingsPreset {
    const params = this.route.snapshot.queryParamMap;
    const num = (key: string): number | undefined => {
      const raw = params.get(key);
      const n = raw === null || raw === "" ? NaN : Number(raw);
      return Number.isInteger(n) && n >= 0 ? n : undefined;
    };
    const known = (value: number | undefined, e: object): boolean =>
      value !== undefined && Object.values(e).includes(value);

    const branchId = num("branchId");
    const tab = num("tab");
    const status = num("status");
    const type = num("type");
    const barberId = num("barberId");

    return {
      branchId: branchId !== undefined && branchId > 0 ? branchId : undefined,
      tab: known(tab, BookingTab) ? (tab as BookingTab) : undefined,
      statuses: known(status, BookingStatus) ? [status as BookingStatus] : undefined,
      type: known(type, BookingType) ? (type as BookingType) : undefined,
      barberId: barberId !== undefined && barberId > 0 ? barberId : undefined,
    };
  }

  /** The chip names the coupon (needs `Coupon.View`); without it, or on a failure, it shows `#id`. */
  private loadCouponCode(couponId: number | undefined): void {
    this.couponCode.set(null);
    if (couponId === undefined || !this.auth.hasPermission(PERMISSIONS.Coupon.View)) return;
    this.coupons.getCoupon(couponId).subscribe((coupon) => {
      if (this.couponId() === couponId) this.couponCode.set(coupon?.code ?? null);
    });
  }

  // ── Filtering / paging ───────────────────────────────
  protected onBranch(value: string): void {
    if (value === "") return;
    this.rangeError.set(false);
    this.service.selectBranch(Number(value));
  }

  protected onTab(value: string): void {
    this.service.setTab(Number(value) as BookingTab);
  }

  protected onSearch(term: string): void {
    // Ignore emissions that change nothing (e.g. typing then deleting a trailing space).
    const search = toWesternDigits(term.trim()) || undefined;
    if (search === this.query().search) return;
    this.service.setFilters({ search });
  }

  protected onBarber(value: string): void {
    this.service.setFilters({ barberId: value === "" ? undefined : Number(value) });
  }

  protected onType(value: string): void {
    this.service.setFilters({ type: value === "" ? undefined : (Number(value) as BookingType) });
  }

  protected onStatus(value: string): void {
    this.service.setFilters({
      statuses: value === "" ? undefined : [Number(value) as BookingStatus],
    });
  }

  protected onPaymentMethod(value: string): void {
    this.service.setFilters({
      paymentMethods: value === "" ? undefined : [Number(value) as PaymentMethod],
    });
  }

  protected onFrom(value: string): void {
    const to = this.query().dateTo;
    this.rangeError.set(false);
    // A start date after the end date: the old end date no longer makes sense, so drop it.
    this.service.setFilters({
      dateFrom: value || undefined,
      dateTo: value && to && to < value ? undefined : to,
    });
  }

  protected onTo(value: string): void {
    const from = this.query().dateFrom;
    if (value && from && value < from) {
      this.rangeError.set(true); // not applied: the API would answer 400
      return;
    }
    this.rangeError.set(false);
    this.service.setFilters({ dateTo: value || undefined });
  }

  protected clearFilters(): void {
    this.rangeError.set(false);
    this.service.clearFilters();
  }

  /** Leave one coupon's bookings: drop `?couponId=` and go back to the branch's list. */
  protected clearCoupon(): void {
    this.rangeError.set(false);
    this.router.navigate([], {
      queryParams: { couponId: null },
      queryParamsHandling: "merge",
      replaceUrl: true,
    });
    this.service.clearCoupon();
  }

  /** Leave one customer's bookings: drop `?customerId=` and go back to the branch's list. */
  protected clearCustomer(): void {
    this.rangeError.set(false);
    this.router.navigate([], {
      queryParams: { customerId: null },
      queryParamsHandling: "merge",
      replaceUrl: true,
    });
    this.service.clearCustomer();
  }

  /** A row (or its booking number) opens the booking's details page. */
  protected open(row: BookingRow): void {
    this.router.navigate(["/main/bookings", row.id]);
  }

  protected onPage(page: number): void {
    this.service.setPage(page);
  }

  protected reload(): void {
    this.service.load();
  }

  // ── Helpers ──────────────────────────────────────────
  private valueOf(value: number | undefined): string {
    return value === undefined ? "" : String(value);
  }

  private toRow(b: BookingListItem, lang: string, currency: string): BookingRow {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    return {
      id: b.id,
      number: b.bookingNumber,
      typeLabel: b.type === BookingType.Regular ? null : t(bookingTypeKey(b.type)),
      typeVariant: bookingTypeVariant(b.type),
      date: formatBookingDate(b.startAt, lang),
      time: formatBookingTime(b.startAt, lang),
      customerName: b.customer.fullName,
      customerPhone: b.customer.phoneNumber,
      services: bookingItemsLabel(b.items, lang),
      barber: b.barber.fullName,
      amount: isPointsPayment(b.payment.method)
        ? t("BOOKINGS.PAID_WITH_POINTS")
        : formatPrice(b.payment.totalPrice, lang, currency),
      paidWithPoints: isPointsPayment(b.payment.method),
      methodLabel: t(paymentMethodKey(b.payment.method)),
      methodIcon: paymentMethodIcon(b.payment.method),
      statusLabel: t(bookingStatusKey(b.status, b.isInProgress)),
      statusVariant: bookingStatusVariant(b.status, b.isInProgress),
    };
  }
}
