import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import {
  DataTableCardDirective,
  DataTableColumnDirective,
  DataTableComponent,
} from "@shared/components/data-table/data-table.component";
import { DetailsHeroComponent } from "@shared/components/details-hero/details-hero.component";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { InfoItem, InfoListComponent } from "@shared/components/info-list/info-list.component";
import { KeyFact, KeyFactsComponent } from "@shared/components/key-facts/key-facts.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import {
  StatusBadgeComponent,
  StatusBadgeVariant,
} from "@shared/components/status-badge/status-badge.component";
import { PaginationMeta } from "@shared/model/api_response.model";
import { TABLE_PAGE_SIZE } from "@shared/model/pagination.constants";
import { TabItem, TabsComponent } from "@shared/components/tabs/tabs.component";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { localizedName } from "../../../barbers/utils/barber-labels.util";
import { BookingType, RefundStatus } from "../../../bookings/model/booking.model";
import {
  formatBookingDate,
  formatBookingTime,
  formatCairoDate,
} from "../../../bookings/utils/booking-dates.util";
import {
  bookingItemsLabel,
  bookingStatusKey,
  bookingStatusVariant,
  bookingTypeKey,
  bookingTypeVariant,
  refundStatusKey,
} from "../../../bookings/utils/booking-labels.util";
import { cairoToday } from "../../../offers/utils/offer-dates.util";
import { formatPrice } from "../../../services/utils/service-price.util";
import { CustomerDetails, CustomerPointsEntry, PointsEntryType } from "../../model/customer.model";
import {
  CustomerDetailsService,
  CustomerLoadResult,
  CustomerPointsResult,
} from "../../service/customer-details.service";
import { lastVisitKey, lastVisitOf } from "../../utils/customer-labels.util";

const LIST_ROUTE = "/main/customers";

type ViewState = "loading" | "ready" | "notFound" | "failed";

/** The two panels under the figures. */
type ProfileTab = "bookings" | "points";

/** The points history loads the first time its tab opens (and again on a retry). */
type PointsState = "idle" | "loading" | "ready" | "failed";

const TAB_PREFIX = "customer-tab";
const POINTS_BADGE: Record<PointsEntryType, StatusBadgeVariant> = {
  [PointsEntryType.Earned]: "success",
  [PointsEntryType.Redeemed]: "neutral",
  [PointsEntryType.Returned]: "info",
  [PointsEntryType.Expired]: "danger",
};
const POINTS_LABEL: Record<PointsEntryType, string> = {
  [PointsEntryType.Earned]: "CUSTOMERS.PROFILE.POINTS_TYPE.EARNED",
  [PointsEntryType.Redeemed]: "CUSTOMERS.PROFILE.POINTS_TYPE.REDEEMED",
  [PointsEntryType.Returned]: "CUSTOMERS.PROFILE.POINTS_TYPE.RETURNED",
  [PointsEntryType.Expired]: "CUSTOMERS.PROFILE.POINTS_TYPE.EXPIRED",
};

/** One row of the points history, formatted once per page and language. */
export interface PointsRow {
  id: number;
  typeLabel: string;
  typeVariant: StatusBadgeVariant;
  /** "+300" / "−300". */
  points: string;
  /** Adds to the balance (green) or takes from it. */
  positive: boolean;
  /** The booking behind the row (opens its details); null when there is none. */
  bookingId: number | null;
  bookingNumber: string | null;
  /** When it happened. */
  date: string;
  /** "Expires Jun 3, 2027" — only on rows that ADD points and have an expiry date. */
  expires: string | null;
}

/** One of the customer's latest bookings, formatted once per customer and language. */
export interface CustomerBookingRow {
  id: number;
  number: string;
  /** Regular bookings show no badge — only VIP and Home do. */
  typeLabel: string | null;
  typeVariant: StatusBadgeVariant;
  when: string;
  services: string;
  /** "Karim Adel · Nasr City". */
  where: string;
  amount: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  /** "Cancelled by customer" / "Cancelled by branch" — Cancelled bookings only. */
  cancelledBy: string | null;
  /** "Refund waiting · EGP 96" — Cancelled / Expired / Missed bookings only. */
  refundText: string | null;
  refundWaiting: boolean;
  /** "EGP 70 fee" — missed bookings only. */
  feeText: string | null;
  /** Nothing was transferred: the points paid for the whole booking (`totalPrice` 0). */
  paidWithPoints: boolean;
  /** "4" stars of a rated completed booking. */
  rating: string | null;
}

/** Everything the page shows, formatted once per customer and language. */
export interface CustomerView {
  name: string;
  phone: string;
  email: string;
  imageUrl: string | null;
  /** "Customer since Mar 4, 2026". */
  since: string;
  visits: string;
  missed: string;
  /** "Last missed: Sep 3, 2026" — null when the customer never missed a booking. */
  lastMissed: string | null;
  /** The figures under the hero: visits, missed bookings, all bookings, points. */
  facts: KeyFact[];
  /** Phone and email, as rows. */
  contact: InfoItem[];
  /** All bookings ("All bookings (14)"); the link is hidden when there are none. */
  bookingsCount: number;
  bookingsCountText: string;
  bookings: CustomerBookingRow[];
}

/**
 * Customer profile (`/main/customers/:id`) — read-only view of `GET /customers/{id}`: who the
 * customer is (name, phone, email, since), how often they came (visits) and missed, and their
 * latest 5 bookings. Everything covers ALL branches (the branch selector doesn't filter it).
 *
 * "All bookings (N)" opens the Bookings list filtered to this customer (`?customerId=`). A booking
 * opens its details page. A missing customer gets its own message, not a retry.
 *
 * Points: the balance is a tile of the figures; the history (`GET /customers/{id}/points`, paged,
 * newest first) is the second tab, loaded the first time it opens. Both need `Customer.View`.
 *
 * Not built, on purpose (the contract says so): total paid, addresses, blocking.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-customer-profile",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    AppButtonComponent,
    AvatarComponent,
    DataTableCardDirective,
    DataTableColumnDirective,
    DataTableComponent,
    DetailsHeroComponent,
    DetailsSectionComponent,
    InfoListComponent,
    KeyFactsComponent,
    StatusBadgeComponent,
    TabsComponent,
    SkeletonComponent,
    FailedStateComponent,
    EmptyStateComponent,
  ],
  templateUrl: "./customer-profile.html",
  styleUrl: "./customer-profile.scss",
})
export class CustomerProfilePage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly details = inject(CustomerDetailsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly breadcrumbs = inject(BreadcrumbService);

  protected readonly id = Number(this.route.snapshot.paramMap.get("id"));

  protected readonly customer = signal<CustomerDetails | null>(null);
  protected readonly state = signal<ViewState>("loading");

  protected readonly view = computed<CustomerView | null>(() => {
    const c = this.customer();
    return c ? this.toView(c, this.language.currentLang()) : null;
  });

  // ── Tabs and the points history ─────────────────────
  protected readonly tab = signal<ProfileTab>("bookings");
  protected readonly tabPrefix = TAB_PREFIX;
  protected readonly panelId = "customer-panel";
  protected readonly pointsPageSize = TABLE_PAGE_SIZE;

  protected readonly pointsState = signal<PointsState>("idle");
  /** A later page is loading: the rows on screen stay, the table shows its busy state. */
  protected readonly pointsBusy = signal(false);
  protected readonly pointsEntries = signal<CustomerPointsEntry[]>([]);
  protected readonly pointsMeta = signal<PaginationMeta | null>(null);

  protected readonly tabs = computed<TabItem[]>(() => {
    this.language.currentLang();
    return [
      { value: "bookings", label: this.translate.instant("CUSTOMERS.PROFILE.TAB_BOOKINGS") },
      { value: "points", label: this.translate.instant("CUSTOMERS.PROFILE.TAB_POINTS") },
    ];
  });

  protected readonly pointsRows = computed<PointsRow[]>(() => {
    const lang = this.language.currentLang();
    return this.pointsEntries().map((e) => this.toPointsRow(e, lang));
  });

  ngOnInit(): void {
    if (!Number.isInteger(this.id) || this.id <= 0) {
      this.router.navigate([LIST_ROUTE]);
      return;
    }

    this.load();
  }

  /** A row of the bookings table opens that booking. */
  protected openBooking(row: CustomerBookingRow): void {
    this.router.navigate(["/main/bookings", row.id]);
  }

  protected onTab(value: string): void {
    if (value !== "bookings" && value !== "points") return;
    this.tab.set(value);
    if (value === "points" && this.pointsState() === "idle") this.loadPoints(1);
  }

  /** A row of the points table opens the booking behind it. */
  protected openPointsBooking(row: PointsRow): void {
    if (row.bookingId !== null) this.router.navigate(["/main/bookings", row.bookingId]);
  }

  /** One page of the history: the first (or a retry) shows the skeleton, the others keep the rows. */
  protected loadPoints(page: number): void {
    if (this.pointsEntries().length) this.pointsBusy.set(true);
    else this.pointsState.set("loading");
    this.details
      .getPoints(this.id, page, this.pointsPageSize)
      .subscribe((result) => this.applyPoints(result));
  }

  /** First read (or a retry): shows the skeleton. */
  protected load(): void {
    this.state.set("loading");
    this.details.getCustomer(this.id).subscribe((result) => this.apply(result));
  }

  // ── Helpers ──────────────────────────────────────────
  private apply(result: CustomerLoadResult): void {
    switch (result.kind) {
      case "ok":
        this.customer.set(result.customer);
        this.state.set("ready");
        // The route's static breadcrumb says "Customer profile"; swap in the customer's name.
        this.breadcrumbs.setBreadcrumbs([
          { label: "LAYOUT.NAV.CUSTOMERS", route: LIST_ROUTE },
          { label: result.customer.fullName },
        ]);
        return;
      case "notFound":
        this.customer.set(null);
        this.state.set("notFound");
        return;
      case "failed":
        this.state.set("failed");
    }
  }

  private applyPoints(result: CustomerPointsResult): void {
    this.pointsBusy.set(false);
    switch (result.kind) {
      case "ok":
        this.pointsEntries.set(result.entries);
        this.pointsMeta.set(result.meta);
        this.pointsState.set("ready");
        return;
      case "notFound":
        // the profile says "not found"; the history can't load for a customer that is gone
        this.customer.set(null);
        this.state.set("notFound");
        return;
      case "failed":
        this.pointsState.set("failed");
    }
  }

  private toPointsRow(e: CustomerPointsEntry, lang: string): PointsRow {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const number = (value: number): string =>
      new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US").format(value);
    const positive = e.points > 0;

    return {
      id: e.id,
      typeLabel: t(POINTS_LABEL[e.type] ?? "CUSTOMERS.PROFILE.POINTS_TYPE.UNKNOWN"),
      typeVariant: POINTS_BADGE[e.type] ?? "neutral",
      points: `${positive ? "+" : "−"}${number(Math.abs(e.points))}`,
      positive,
      bookingId: e.bookingId,
      bookingNumber: e.bookingNumber,
      date: formatCairoDate(e.createdAt, lang),
      expires:
        positive && e.expiresAt
          ? t("CUSTOMERS.PROFILE.POINTS_EXPIRES", { date: formatCairoDate(e.expiresAt, lang) })
          : null,
    };
  }

  private toView(c: CustomerDetails, lang: string): CustomerView {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const currency = t("SERVICES.CURRENCY");
    const locale = lang === "ar" ? "ar-EG" : "en-US";
    const number = (value: number): string => new Intl.NumberFormat(locale).format(value);
    const today = cairoToday();
    const day = (value: string): string => {
      const visit = lastVisitOf(value, today);
      return visit.kind === "date"
        ? formatBookingDate(`${visit.day}T00:00:00`, lang)
        : t(lastVisitKey(visit));
    };

    return {
      name: c.fullName,
      phone: c.phoneNumber,
      email: c.email,
      imageUrl: c.imageUrl,
      since: formatCairoDate(c.createdAt, lang),
      visits: number(c.visitsCount),
      missed: number(c.missedCount),
      lastMissed: c.lastMissedDate ? day(c.lastMissedDate) : null,
      facts: [
        { label: t("CUSTOMERS.PROFILE.VISITS"), value: number(c.visitsCount), strong: true },
        {
          label: t("CUSTOMERS.PROFILE.MISSED"),
          value: number(c.missedCount),
          tone: c.missedCount > 0 ? "danger" : "default",
          hint: c.lastMissedDate
            ? t("CUSTOMERS.PROFILE.LAST_MISSED", { date: day(c.lastMissedDate) })
            : undefined,
        },
        { label: t("CUSTOMERS.PROFILE.BOOKINGS_COUNT"), value: number(c.bookingsCount) },
        {
          label: t("CUSTOMERS.PROFILE.POINTS"),
          value: number(c.pointsBalance),
          hint: t("CUSTOMERS.PROFILE.POINTS_HINT"),
          hintIcon: "pi pi-star",
        },
      ],
      contact: [
        {
          label: t("CUSTOMERS.PROFILE.PHONE"),
          value: c.phoneNumber,
          href: `tel:${c.phoneNumber}`,
          ltr: true,
          icon: "pi pi-phone",
        },
        {
          label: t("CUSTOMERS.PROFILE.EMAIL"),
          value: c.email,
          href: `mailto:${c.email}`,
          ltr: true,
          icon: "pi pi-envelope",
        },
      ],
      bookingsCount: c.bookingsCount,
      bookingsCountText: number(c.bookingsCount),
      bookings: c.latestBookings.map((b) => {
        const refund = b.refund;
        return {
          id: b.id,
          number: b.bookingNumber,
          typeLabel: b.type === BookingType.Regular ? null : t(bookingTypeKey(b.type)),
          typeVariant: bookingTypeVariant(b.type),
          when: `${formatBookingDate(b.startAt, lang)} · ${formatBookingTime(b.startAt, lang)}`,
          services: bookingItemsLabel(b.items, lang),
          where: `${b.barber.fullName} · ${localizedName(b.branch, lang)}`,
          // 0 = the points paid for all of it (the transfer was nothing)
          amount:
            b.totalPrice === 0
              ? t("BOOKINGS.PAID_WITH_POINTS")
              : formatPrice(b.totalPrice, lang, currency),
          paidWithPoints: b.totalPrice === 0,
          statusLabel: t(bookingStatusKey(b.status, b.isInProgress)),
          statusVariant: bookingStatusVariant(b.status, b.isInProgress),
          cancelledBy:
            b.cancelledByBranch === null
              ? null
              : t(
                  b.cancelledByBranch
                    ? "CUSTOMERS.PROFILE.BY_BRANCH"
                    : "CUSTOMERS.PROFILE.BY_CUSTOMER",
                ),
          refundText: refund
            ? t("BOOKINGS.REFUND_LINE", {
                status: t(refundStatusKey(refund.status)),
                amount: formatPrice(refund.amount, lang, currency),
              })
            : null,
          refundWaiting: refund?.status === RefundStatus.Waiting,
          feeText:
            refund?.feeAmount != null
              ? t("BOOKINGS.FEE", { amount: formatPrice(refund.feeAmount, lang, currency) })
              : null,
          rating: b.rating === null ? null : number(b.rating),
        };
      }),
    };
  }
}
