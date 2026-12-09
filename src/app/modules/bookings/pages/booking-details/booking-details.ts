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

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import {
  ActionMenuComponent,
  ActionMenuItem,
} from "@shared/components/action-menu/action-menu.component";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import { DetailsHeroComponent } from "@shared/components/details-hero/details-hero.component";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { InfoItem, InfoListComponent } from "@shared/components/info-list/info-list.component";
import { KeyFact, KeyFactsComponent } from "@shared/components/key-facts/key-facts.component";
import {
  BannerTone,
  StatusBannerComponent,
} from "@shared/components/status-banner/status-banner.component";
import {
  StatusStepperComponent,
  StepGroup,
} from "@shared/components/status-stepper/status-stepper.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import {
  StatusBadgeComponent,
  StatusBadgeVariant,
} from "@shared/components/status-badge/status-badge.component";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { localizedName } from "../../../barbers/utils/barber-labels.util";
import { AuthService } from "../../../auth/service/auth.service";
import { RejectDialogComponent } from "../../../payment-reviews/components/reject-dialog/reject-dialog.component";
import { formatDuration, formatPrice } from "../../../services/utils/service-price.util";
import {
  ReassignBarberDialogComponent,
  ReassignOption,
} from "../../components/reassign-barber-dialog/reassign-barber-dialog.component";
import {
  BookingDetails,
  BookingStatus,
  BookingType,
  PaymentMethod,
  RefundStatus,
} from "../../model/booking.model";
import { BookingDetailsService, BookingLoadResult } from "../../service/booking-details.service";
import {
  addMinutesToStartAt,
  formatBookingDateLong,
  formatBookingDateShort,
  formatBookingTime,
  formatCairoDateTime,
} from "../../utils/booking-dates.util";
import {
  bookingStatusKey,
  bookingStatusVariant,
  bookingTypeKey,
  bookingTypeVariant,
  cancelReasonKey,
  localizedItemName,
  paymentMethodIcon,
  paymentMethodKey,
  refundStatusKey,
  refundStatusVariant,
} from "../../utils/booking-labels.util";

const LIST_ROUTE = "/main/bookings";

/** The longest reason the API accepts for a cancellation. */
const CANCEL_REASON_MAX = 500;

type ViewState = "loading" | "ready" | "notFound" | "failed";

/** The route of the payment-review queue, where a waiting booking is approved or rejected. */
const REVIEWS_ROUTE = "/main/bookings/payment-reviews";

/** Which steps of the booking's life are shown, in order (`BOOKINGS.DETAILS.STEP.*`). */
const STEPS = ["PAYMENT_REVIEW", "CONFIRMED", "IN_PROGRESS", "COMPLETED"] as const;

/** The note shown for a booking that ended without being completed (cancelled, rejected…). */
export interface BookingBanner {
  tone: BannerTone;
  icon: string;
  title: string;
  /** What happened (may be empty — a cancellation has its own card). */
  text: string | null;
}

/** Everything the page shows, formatted once per booking and language. */
export interface BookingView {
  number: string;
  dateLong: string;
  time: string;
  duration: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  typeLabel: string;
  /** Regular bookings show no type badge (like the list); VIP and Home do. */
  showType: boolean;
  typeVariant: StatusBadgeVariant;
  barber: string;
  /** "4.9", or `null` while the barber has no reviews. */
  rating: string | null;
  /** Home bookings have no chair. */
  chair: string | null;
  branch: string;
  /** Home bookings only. In the CUSTOMER's language, so it is shown with `dir="auto"`. */
  homeAddress: string | null;
  /** The customer's notes for the barber (Home bookings only). */
  homeNotes: string | null;
  /** Opens the home pin in Google Maps (`https://maps.google.com/?q=lat,lng`); null without a pin. */
  mapUrl: string | null;
  items: Array<{ name: string; duration: string; price: string }>;
  subtotal: string;
  total: string;
  /** Paid fully with points: nothing was transferred, so the total reads "Paid with points". */
  paidWithPoints: boolean;
  /** The subtotal row shows when there are several services OR points took something off. */
  showSubtotal: boolean;
  /** "−EGP 50" — the coupon discount; null when no coupon was used. */
  couponDiscount: string | null;
  /** The code of that coupon ("SUMMER20"). */
  couponCode: string | null;
  /** "−EGP 40" — the points discount; null when no points were used. */
  pointsDiscount: string | null;
  /** "400 points" — what the discount cost; null when no points were used. */
  pointsUsed: string | null;
  /** What happened to the points of a booking that ended without a visit; null otherwise. */
  pointsNote: string | null;
  methodLabel: string;
  methodIcon: string;
  customerId: number;
  customerName: string;
  customerPhone: string;
  visits: string;
  missed: string;
  /** The customer has missed at least one booking. */
  hasMissed: boolean;
  refund: {
    statusLabel: string;
    statusVariant: StatusBadgeVariant;
    amount: string;
    fee: string | null;
  } | null;
  /** The server allows "Start session" right now (`actions.canStart`). */
  canStart: boolean;
  /** The server allows "End session" right now. */
  canEnd: boolean;
  /** The server allows "Missed" right now (`actions.canNoShow`): not once the session was started. */
  canNoShow: boolean;
  /** Pending / confirmed and not ended: the branch may cancel it. */
  canCancel: boolean;
  /** The server allows "Change barber" right now (`actions.canReassign`). */
  canReassign: boolean;
  /** A refund is owed and the branch can record that it sent it (`actions.canMarkRefunded`). */
  canRefund: boolean;
  /** Cancelled bookings only. */
  cancellation: {
    byBranch: boolean;
    /** The staff member (branch cancellations only). */
    by: string | null;
    when: string;
    /** What the staff wrote, or the reason the customer picked; null when there is none. */
    reason: string | null;
  } | null;
  /** "Friday, November 20, 2026 · 7:00 PM – 7:50 PM". */
  subtitle: string;
  /** What state the booking is in and what can be done — one short sentence (none once it ended). */
  message: string | null;
  /** "2 services". */
  servicesCount: string;
  /** The cancellation details (Cancelled bookings only). */
  cancellationRows: InfoItem[];
  /** Amount and fee of the refund (when the booking has one). */
  refundRows: InfoItem[];
  /** The four overview tiles: date & time, duration, barber, total. */
  facts: KeyFact[];
  /** Index in {@link STEPS} the booking is at, or `null` when it ended another way (banner). */
  step: number | null;
  /** A Completed booking: every step is finished. */
  stepsDone: boolean;
  banner: BookingBanner | null;
  /** Where the booking is: branch, chair or home address. */
  location: InfoItem[];
  /** Initials-based avatar of the customer, the phone to call. */
  customerContact: string;
}

/**
 * Booking details (`/main/bookings/:id`) — everything `GET /bookings/{id}` returns (header,
 * appointment, services & payment, customer, refund, cancellation) plus the actions on the booking
 * (all `Booking.Manage`, each shown when the server allows it):
 *
 * - **Start session** (`actions.canStart`): the customer is in the chair (or the barber reached the
 *   home) — from 15 minutes before the booked time; a started session can no longer be marked missed;
 * - **End session** (`actions.canComplete`) and **Missed** (`actions.canNoShow`): a Confirmed booking
 *   that has started / whose time has come;
 * - **Cancel booking** (`actions.canCancel`): the branch cancels with a reason the customer sees;
 * - **Change barber** (`actions.canReassign`): moves the booking to another barber of its branch;
 * - **Refund sent** (`actions.canMarkRefunded`): in the refund card — the branch returned the money
 *   OUTSIDE the app and this records it (it asks first: it can't be undone).
 *
 * Every action asks first, then re-reads the booking so the status and the allowed actions are the
 * server's. It is re-read after a FAILURE too (400 / 404 / 409): what the page showed was out of
 * date. A missing booking gets its own message, not a retry.
 *
 * The customer is NOT notified by the backend yet (no notifications module): cancelling and
 * changing the barber say so, and the customer card keeps its call link.
 *
 * The customer card links to the customer's profile (`Customer.View`).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-booking-details",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    ActionMenuComponent,
    AvatarComponent,
    DetailsHeroComponent,
    DetailsSectionComponent,
    InfoListComponent,
    KeyFactsComponent,
    StatusBannerComponent,
    StatusStepperComponent,
    AppButtonComponent,
    StatusBadgeComponent,
    SkeletonComponent,
    FailedStateComponent,
    EmptyStateComponent,
    ConfirmModalComponent,
    RejectDialogComponent,
    ReassignBarberDialogComponent,
  ],
  templateUrl: "./booking-details.html",
  styleUrl: "./booking-details.scss",
})
export class BookingDetailsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly details = inject(BookingDetailsService);
  private readonly auth = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly breadcrumbs = inject(BreadcrumbService);

  protected readonly id = Number(this.route.snapshot.paramMap.get("id"));

  protected readonly booking = signal<BookingDetails | null>(null);
  protected readonly state = signal<ViewState>("loading");
  protected readonly confirmOpen = signal(false);
  protected readonly startOpen = signal(false);
  protected readonly noShowOpen = signal(false);
  protected readonly cancelOpen = signal(false);
  protected readonly refundOpen = signal(false);
  protected readonly reassignOpen = signal(false);
  protected readonly reassignLoading = signal(false);
  protected readonly reassignOptions = signal<ReassignOption[]>([]);
  protected readonly saving = this.details.saving;
  protected readonly cancelReasonMax = CANCEL_REASON_MAX;

  /** Lazy on purpose: the route guard stays the real boundary. */
  protected readonly canManage = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Booking.Manage),
  );

  /** The "Customer profile" link: the Customers module has its own permission. */
  protected readonly canViewCustomer = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Customer.View),
  );

  protected readonly view = computed<BookingView | null>(() => {
    const b = this.booking();
    return b ? this.toView(b, this.language.currentLang()) : null;
  });

  /** May this user open the payment-review queue? (a waiting booking's next step) */
  private readonly canReview = computed(() => this.auth.hasPermission(PERMISSIONS.Booking.Review));

  /** The steps' names. */
  protected readonly stepLabels = computed(() => {
    this.language.currentLang();
    return STEPS.map((k) => this.translate.instant(`BOOKINGS.DETAILS.STEP.${k}`));
  });

  /** Payment review and the appointment itself are two different phases: the first step apart. */
  protected readonly stepGroups = computed<StepGroup[]>(() => {
    this.language.currentLang();
    return [
      { label: this.translate.instant("BOOKINGS.DETAILS.GROUP_PAYMENT"), span: 1 },
      {
        label: this.translate.instant("BOOKINGS.DETAILS.GROUP_APPOINTMENT"),
        span: STEPS.length - 1,
      },
    ];
  });

  /**
   * The Actions menu: only what the server allows (`actions.*`) and the user may do. The destructive
   * one is last and apart. A booking waiting for its payment review can also jump to the review
   * queue (a link, not an action on the booking).
   */
  protected readonly menuItems = computed<ActionMenuItem[]>(() => {
    const v = this.view();
    const b = this.booking();
    if (!v || !b) return [];
    this.language.currentLang();
    const t = (key: string): string => this.translate.instant(key);

    const items: ActionMenuItem[] = [];
    if (b.status === BookingStatus.PendingReview && this.canReview()) {
      items.push({
        id: "review",
        label: t("BOOKINGS.DETAILS.REVIEW_PAYMENT"),
        icon: "pi pi-wallet",
      });
    }
    if (!this.canManage()) return items;

    if (v.canEnd) {
      items.push({
        id: "end",
        label: t("BOOKINGS.DETAILS.END_SESSION"),
        icon: "pi pi-check-circle",
      });
    }
    if (v.canNoShow) {
      items.push({ id: "noShow", label: t("BOOKINGS.DETAILS.NO_SHOW"), icon: "pi pi-user-minus" });
    }
    if (v.canReassign) {
      items.push({
        id: "reassign",
        label: t("BOOKINGS.DETAILS.CHANGE_BARBER"),
        icon: "pi pi-user-edit",
      });
    }
    if (v.canCancel) {
      items.push({
        id: "cancel",
        label: t("BOOKINGS.DETAILS.CANCEL_BOOKING"),
        icon: "pi pi-times-circle",
        danger: true,
        separatorBefore: items.length > 0,
      });
    }
    return items;
  });

  protected runMenu(id: string): void {
    switch (id) {
      case "review":
        this.router.navigate([REVIEWS_ROUTE]);
        return;
      case "end":
        this.askEnd();
        return;
      case "noShow":
        this.askNoShow();
        return;
      case "reassign":
        this.askReassign();
        return;
      case "cancel":
        this.askCancel();
        return;
    }
  }

  ngOnInit(): void {
    if (!Number.isInteger(this.id) || this.id <= 0) {
      this.router.navigate([LIST_ROUTE]);
      return;
    }

    this.load();
  }

  /** First read (or a retry): shows the skeleton. */
  protected load(): void {
    this.state.set("loading");
    this.details.getBooking(this.id).subscribe((result) => this.apply(result, true));
  }

  protected askStart(): void {
    if (!this.canManage() || !this.view()?.canStart) return;
    this.startOpen.set(true);
  }

  /** Start the session, then re-read: the result (or the 404 / 409 explanation) was already toasted. */
  protected confirmStart(): void {
    if (this.saving()) return;

    this.details.start(this.id).subscribe(() => {
      this.startOpen.set(false);
      this.refresh();
    });
  }

  protected askEnd(): void {
    if (!this.canManage() || !this.view()?.canEnd) return;
    this.confirmOpen.set(true);
  }

  /** End the session, then re-read: the result (or the 404 / 409 explanation) was already toasted. */
  protected confirmEnd(): void {
    if (this.saving()) return;

    this.details.complete(this.id).subscribe(() => {
      this.confirmOpen.set(false);
      this.refresh();
    });
  }

  protected askNoShow(): void {
    if (!this.canManage() || !this.view()?.canNoShow) return;
    this.noShowOpen.set(true);
  }

  protected confirmNoShow(): void {
    if (this.saving()) return;

    this.details.markNoShow(this.id).subscribe(() => {
      this.noShowOpen.set(false);
      this.refresh();
    });
  }

  protected askRefund(): void {
    if (!this.canManage() || !this.view()?.canRefund) return;
    this.refundOpen.set(true);
  }

  /** The branch already returned the money outside the app; this only records it. */
  protected confirmRefund(): void {
    if (this.saving()) return;

    this.details.markRefunded(this.id).subscribe(() => {
      this.refundOpen.set(false);
      this.refresh();
    });
  }

  protected askCancel(): void {
    if (!this.canManage() || !this.view()?.canCancel) return;
    this.cancelOpen.set(true);
  }

  /** `reason` is already trimmed and non-empty (the dialog guarantees it). */
  protected confirmCancel(reason: string): void {
    if (this.saving()) return;

    this.details.cancel(this.id, reason).subscribe(() => {
      this.cancelOpen.set(false);
      this.refresh();
    });
  }

  /** Opens the dialog at once and fills it with the branch's other active barbers when they arrive. */
  protected askReassign(): void {
    const booking = this.booking();
    if (!this.canManage() || !this.view()?.canReassign || !booking) return;

    this.reassignOptions.set([]);
    this.reassignLoading.set(true);
    this.reassignOpen.set(true);
    this.details.loadReassignOptions(booking).subscribe((barbers) => {
      this.reassignOptions.set(barbers.map((b) => ({ id: b.id, label: b.fullName })));
      this.reassignLoading.set(false);
    });
  }

  protected confirmReassign(barberId: number): void {
    if (this.saving()) return;

    this.details.reassignBarber(this.id, barberId).subscribe(() => {
      this.reassignOpen.set(false);
      this.refresh();
    });
  }

  protected endMessage(): string {
    return this.messageOf("BOOKINGS.DETAILS.END_MESSAGE");
  }

  protected noShowMessage(): string {
    return this.messageOf("BOOKINGS.DETAILS.NO_SHOW_MESSAGE");
  }

  protected refundMessage(): string {
    return this.messageOf("BOOKINGS.DETAILS.REFUND_MESSAGE");
  }

  private messageOf(key: string): string {
    const view = this.view();
    return this.translate.instant(key, {
      number: view?.number ?? "",
      name: view?.customerName ?? "",
      amount: view?.refund?.amount ?? "",
    });
  }

  // ── Helpers ──────────────────────────────────────────
  /** Re-read the booking after an action: what the page showed is now out of date. */
  private refresh(): void {
    this.details.getBooking(this.id).subscribe((result) => this.apply(result, false));
  }

  /**
   * `initial`: a failed first read shows the failed state. Otherwise (a re-read after an action) a
   * failure keeps what is on screen — only a 404 replaces it.
   */
  private apply(result: BookingLoadResult, initial: boolean): void {
    switch (result.kind) {
      case "ok":
        this.booking.set(result.booking);
        this.state.set("ready");
        // The route's static breadcrumb says "Booking details"; swap in the booking number.
        this.breadcrumbs.setBreadcrumbs([
          { label: "LAYOUT.NAV.BOOKINGS", route: LIST_ROUTE },
          { label: result.booking.bookingNumber },
        ]);
        return;
      case "notFound":
        this.booking.set(null);
        this.state.set("notFound");
        return;
      case "failed":
        if (initial || !this.booking()) this.state.set("failed");
    }
  }

  private toView(b: BookingDetails, lang: string): BookingView {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const currency = t("SERVICES.CURRENCY");
    const price = (value: number): string => formatPrice(value, lang, currency);
    const units = { h: t("SERVICES.UNITS.H"), min: t("SERVICES.UNITS.MIN") };
    const number = (value: number): string =>
      new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US").format(value);
    const refund = b.refund;
    const cancellation = b.cancellation;
    const clock = (n: number): string =>
      new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(n);
    const endAt = addMinutesToStartAt(b.startAt, b.durationMinutes);
    const timeRange = endAt
      ? `${formatBookingTime(b.startAt, lang)} – ${formatBookingTime(endAt, lang)}`
      : formatBookingTime(b.startAt, lang);
    const branch = localizedName(b.branch, lang);
    const usedPoints = b.payment.pointsUsed > 0;
    const usedCoupon = b.payment.couponCode !== null || b.payment.couponDiscount > 0;
    const paidWithPoints = b.payment.method === PaymentMethod.Points;
    const pointsText = usedPoints
      ? t("BOOKINGS.DETAILS.POINTS_COUNT", { count: number(b.payment.pointsUsed) })
      : null;
    // The backend handles the points by itself: reject / expiry / cancel give them back, a missed
    // booking keeps them (and completion earns new ones). Say so, so nobody wonders what is owed.
    const pointsGivenBack =
      b.status === BookingStatus.Rejected ||
      b.status === BookingStatus.Expired ||
      b.status === BookingStatus.Cancelled;
    const pointsNote =
      usedPoints && pointsGivenBack
        ? t("BOOKINGS.DETAILS.POINTS_RETURNED", { points: pointsText })
        : usedPoints && b.status === BookingStatus.NoShow
          ? t("BOOKINGS.DETAILS.POINTS_KEPT", { points: pointsText })
          : null;
    const refundText = refund
      ? t("BOOKINGS.REFUND_LINE", {
          status: t(refundStatusKey(refund.status)),
          amount: price(refund.amount),
        })
      : null;
    const feeText =
      refund && refund.feeAmount !== null
        ? t("BOOKINGS.FEE", { amount: price(refund.feeAmount) })
        : null;

    // Where it is in its life: a step, or (it ended another way) a banner.
    const flow: Partial<Record<BookingStatus, number>> = {
      [BookingStatus.PendingReview]: 0,
      [BookingStatus.Confirmed]: b.isInProgress ? 2 : 1,
      [BookingStatus.Completed]: 3,
    };
    const step = flow[b.status] ?? null;

    let banner: BookingView["banner"] = null;
    if (b.status === BookingStatus.Cancelled && cancellation) {
      banner = {
        tone: "danger",
        icon: "pi pi-times-circle",
        title: cancellation.cancelledByBranch
          ? t("BOOKINGS.DETAILS.BANNER_CANCELLED_BRANCH", {
              name: cancellation.cancelledByName ?? "",
            })
          : t("BOOKINGS.DETAILS.BANNER_CANCELLED_CUSTOMER"),
        text: null,
      };
    } else if (b.status === BookingStatus.Rejected) {
      banner = {
        tone: "danger",
        icon: "pi pi-ban",
        title: t("BOOKINGS.DETAILS.BANNER_REJECTED"),
        text: t("BOOKINGS.DETAILS.BANNER_REJECTED_TEXT"),
      };
    } else if (b.status === BookingStatus.Expired) {
      banner = {
        tone: "warning",
        icon: "pi pi-hourglass",
        title: t("BOOKINGS.DETAILS.BANNER_EXPIRED"),
        text: t("BOOKINGS.DETAILS.BANNER_EXPIRED_TEXT"),
      };
    } else if (b.status === BookingStatus.NoShow) {
      banner = {
        tone: "warning",
        icon: "pi pi-user-minus",
        title: t("BOOKINGS.DETAILS.BANNER_NO_SHOW"),
        text: t("BOOKINGS.DETAILS.BANNER_NO_SHOW_TEXT"),
      };
    }

    // One short sentence about the state and what can be done (none once the booking has ended).
    let messageKey: string | null = null;
    if (b.status === BookingStatus.PendingReview) {
      messageKey = this.canReview() ? "MSG_PENDING_REVIEW" : "MSG_PENDING";
    } else if (b.status === BookingStatus.Confirmed) {
      messageKey =
        b.isInProgress || b.startedAt
          ? "MSG_STARTED"
          : b.actions.canStart
            ? "MSG_CAN_START"
            : b.actions.canComplete
              ? "MSG_ENDED_OPEN"
              : "MSG_CONFIRMED";
    } else if (b.status === BookingStatus.Completed) {
      messageKey = "MSG_COMPLETED";
    }

    const cancellationRows: InfoItem[] = [];
    if (cancellation) {
      cancellationRows.push(
        {
          label: t("BOOKINGS.DETAILS.CANCELLED_AT"),
          value: formatCairoDateTime(cancellation.cancelledAt, lang),
        },
        {
          label: t("BOOKINGS.DETAILS.CANCELLED_BY"),
          value: cancellation.cancelledByBranch
            ? [t("BOOKINGS.DETAILS.BY_BRANCH"), cancellation.cancelledByName]
                .filter(Boolean)
                .join(" · ")
            : t("BOOKINGS.DETAILS.BY_CUSTOMER"),
        },
      );
      if (cancellation.cancelledByBranch && cancellation.note) {
        cancellationRows.push({
          label: t("BOOKINGS.DETAILS.CANCEL_NOTE"),
          value: cancellation.note,
        });
      } else if (!cancellation.cancelledByBranch && cancellation.reason !== null) {
        cancellationRows.push({
          label: t("BOOKINGS.DETAILS.CANCEL_REASON"),
          value: t(cancelReasonKey(cancellation.reason)),
        });
      }
    }

    const refundRows: InfoItem[] = [];
    if (refund) {
      refundRows.push({ label: t("BOOKINGS.DETAILS.REFUND_AMOUNT"), value: price(refund.amount) });
      if (refund.feeAmount !== null) {
        refundRows.push({
          label: t("BOOKINGS.DETAILS.REFUND_FEE"),
          value: price(refund.feeAmount),
        });
      }
    }

    const location: InfoItem[] = [
      { label: t("BOOKINGS.DETAILS.BRANCH"), value: branch, icon: "pi pi-building" },
    ];
    if (b.chair) {
      location.push({
        label: t("BOOKINGS.DETAILS.CHAIR"),
        value: b.chair.name,
        icon: "pi pi-bookmark",
      });
    }
    // The home address (and notes) are free-form customer text: they get their own block in the
    // template, not a right-aligned row, so a long line wraps and reads in its own direction.

    return {
      number: b.bookingNumber,
      dateLong: formatBookingDateLong(b.startAt, lang),
      time: formatBookingTime(b.startAt, lang),
      duration: formatDuration(b.durationMinutes, units),
      statusLabel: t(bookingStatusKey(b.status, b.isInProgress)),
      statusVariant: bookingStatusVariant(b.status, b.isInProgress),
      typeLabel: t(bookingTypeKey(b.type)),
      showType: true,
      typeVariant: bookingTypeVariant(b.type),
      barber: b.barber.fullName,
      rating:
        b.barber.averageRating === null
          ? null
          : new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            }).format(b.barber.averageRating),
      chair: b.chair?.name ?? null,
      branch: localizedName(b.branch, lang),
      homeAddress: b.homeAddress,
      homeNotes: b.homeAddressNotes,
      mapUrl: b.homeLocation
        ? `https://maps.google.com/?q=${b.homeLocation.latitude},${b.homeLocation.longitude}`
        : null,
      items: b.items.map((i) => ({
        name: localizedItemName(i, lang),
        duration: formatDuration(i.durationMinutes, units),
        price: price(i.price),
      })),
      subtotal: price(b.payment.subtotal),
      total: paidWithPoints ? t("BOOKINGS.PAID_WITH_POINTS") : price(b.payment.totalPrice),
      paidWithPoints,
      showSubtotal: b.items.length > 1 || usedPoints || usedCoupon,
      couponDiscount: usedCoupon ? `−${price(b.payment.couponDiscount)}` : null,
      couponCode: b.payment.couponCode,
      pointsDiscount: usedPoints ? `−${price(b.payment.pointsDiscount)}` : null,
      pointsUsed: pointsText,
      pointsNote,
      methodLabel: t(paymentMethodKey(b.payment.method)),
      methodIcon: paymentMethodIcon(b.payment.method),
      customerId: b.customer.id,
      customerName: b.customer.fullName,
      customerPhone: b.customer.phoneNumber,
      visits: number(b.customer.visitsCount),
      missed: number(b.customer.noShowCount),
      hasMissed: b.customer.noShowCount > 0,
      refund: refund
        ? {
            statusLabel: t(refundStatusKey(refund.status)),
            statusVariant: refundStatusVariant(refund.status as RefundStatus),
            amount: price(refund.amount),
            fee: refund.feeAmount === null ? null : price(refund.feeAmount),
          }
        : null,
      canStart: b.actions.canStart,
      canEnd: b.actions.canComplete,
      canNoShow: b.actions.canNoShow,
      canCancel: b.actions.canCancel,
      canReassign: b.actions.canReassign,
      canRefund: b.actions.canMarkRefunded,
      cancellation: cancellation
        ? {
            byBranch: cancellation.cancelledByBranch,
            by: cancellation.cancelledByName,
            when: formatCairoDateTime(cancellation.cancelledAt, lang),
            reason: cancellation.cancelledByBranch
              ? cancellation.note
              : cancellation.reason === null
                ? null
                : t(cancelReasonKey(cancellation.reason)),
          }
        : null,
      subtitle: `${formatBookingDateLong(b.startAt, lang)} · ${timeRange}`,
      message: messageKey ? t(`BOOKINGS.DETAILS.${messageKey}`) : null,
      servicesCount:
        b.items.length === 1
          ? t("BOOKINGS.DETAILS.SERVICES_COUNT_ONE")
          : t("BOOKINGS.DETAILS.SERVICES_COUNT", { count: number(b.items.length) }),
      cancellationRows,
      refundRows,
      facts: [
        {
          label: t("BOOKINGS.DETAILS.DATE_TIME"),
          value: formatBookingDateShort(b.startAt, lang),
          hint: formatBookingTime(b.startAt, lang),
        },
        { label: t("BOOKINGS.DETAILS.DURATION"), value: formatDuration(b.durationMinutes, units) },
        {
          label: t("BOOKINGS.DETAILS.BARBER"),
          value: b.barber.fullName,
          hint:
            b.barber.averageRating === null
              ? t("BOOKINGS.DETAILS.NO_REVIEWS")
              : `${t("BOOKINGS.DETAILS.RATING")} ${clock(b.barber.averageRating)}`,
          hintIcon: b.barber.averageRating === null ? undefined : "pi pi-star-fill",
        },
        {
          label: t("BOOKINGS.DETAILS.TOTAL"),
          value: paidWithPoints ? t("BOOKINGS.PAID_WITH_POINTS") : price(b.payment.totalPrice),
          hint: pointsText
            ? t("BOOKINGS.DETAILS.POINTS_USED_HINT", { points: pointsText })
            : undefined,
          hintIcon: pointsText ? "pi pi-star" : undefined,
        },
      ],
      step,
      stepsDone: b.status === BookingStatus.Completed,
      banner,
      location,
      customerContact: b.customer.phoneNumber,
    };
  }
}
