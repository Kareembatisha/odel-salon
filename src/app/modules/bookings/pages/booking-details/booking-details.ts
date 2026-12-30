import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
  DestroyRef,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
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
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { StatusBannerComponent } from "@shared/components/status-banner/status-banner.component";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { localizedName } from "@shared/utils/localized-name.util";
import { AuthService } from "../../../auth/service/auth.service";
import { RejectDialogComponent } from "@shared/components/reject-dialog/reject-dialog.component";

import { ReassignBarberDialogComponent } from "../../components/reassign-barber-dialog/reassign-barber-dialog.component";
import {
  BookingDetails,
  BookingStatus,
  CardPaymentStatus,
  PaymentMethod,
  RefundStatus,
} from "../../model/booking.model";
import { BookingDetailsService } from "../../service/booking-details.service";
import {
  addMinutesToStartAt,
  bookingDay,
  cairoNow,
  formatBookingDate,
  formatBookingDateShort,
  formatBookingTime,
  formatCairoDateTime,
} from "@shared/utils/booking-dates.util";
import {
  bookingStatusKey,
  bookingStatusVariant,
  bookingTypeKey,
  bookingTypeVariant,
  cancelReasonKey,
  cardPaymentStatusKey,
  cardPaymentStatusVariant,
  isPointsPayment,
  localizedItemName,
  paymentMethodKey,
  refundStatusKey,
} from "../../utils/booking-labels.util";
import {
  BookingAlert,
  BookingLoadResult,
  BookingStep,
  BookingView,
  ReassignOption,
  ViewState,
} from "../../model/booking-view.model";
import { formatDuration, formatPrice } from "@shared/utils/price.util";

const LIST_ROUTE = "/main/bookings";

/** The longest reason the API accepts for a cancellation. */
const CANCEL_REASON_MAX = 500;

/** The steps of a booking's life, in order (`BOOKINGS.DETAILS.STEP.*`). */
const STEPS = ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] as const;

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
 * - **Retry refund** / **Refunded from Paymob** (`actions.canRetryCardRefund` /
 *   `actions.canMarkCardRefunded`): when the automatic refund of an online payment failed. A wallet
 *   that can only be refunded from the Paymob dashboard has no "Retry refund".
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
    AppButtonComponent,
    AvatarComponent,
    DetailsSectionComponent,
    StatusBadgeComponent,
    StatusBannerComponent,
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

  private readonly destroyRef = inject(DestroyRef);

  /** Follows the URL: Angular keeps this page when it moves to another booking. */
  protected id = NaN;

  protected readonly booking = signal<BookingDetails | null>(null);
  protected readonly state = signal<ViewState>("loading");
  protected readonly confirmOpen = signal(false);
  protected readonly startOpen = signal(false);
  protected readonly noShowOpen = signal(false);
  protected readonly cancelOpen = signal(false);
  protected readonly markCardRefundedOpen = signal(false);
  protected readonly retryCardRefundOpen = signal(false);
  protected readonly reassignOpen = signal(false);
  protected readonly reassignLoading = signal(false);
  protected readonly reassignOptions = signal<ReassignOption[]>([]);
  protected readonly reassignFailed = signal(false);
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

  // Each name on the page opens its own screen — for those who may see that screen.
  protected readonly canViewBranch = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Branch.View),
  );
  protected readonly canViewChairs = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Chair.View),
  );
  protected readonly canViewBarbers = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Barber.View),
  );

  protected readonly view = computed<BookingView | null>(() => {
    const b = this.booking();
    return b ? this.toView(b, this.language.currentLang()) : null;
  });

  /** Behind "...": the destructive one, kept apart from the everyday buttons. */
  protected readonly menuItems = computed<ActionMenuItem[]>(() => {
    this.language.currentLang();
    if (!this.canManage() || !this.view()?.canCancel) return [];
    return [
      {
        id: "cancel",
        label: this.translate.instant("BOOKINGS.DETAILS.CANCEL_BOOKING"),
        icon: "pi pi-times-circle",
        danger: true,
      },
    ];
  });

  protected runMenu(id: string): void {
    if (id === "cancel") this.askCancel();
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.id = Number(params.get("id"));
      this.reset();

      if (!Number.isInteger(this.id) || this.id <= 0) {
        this.router.navigate([LIST_ROUTE]);
        return;
      }

      this.load();
    });
  }

  /** Nothing of the previous booking stays: no data, and no dialog that could act on the new one. */
  private reset(): void {
    this.booking.set(null);
    for (const open of [
      this.confirmOpen,
      this.startOpen,
      this.noShowOpen,
      this.cancelOpen,
      this.markCardRefundedOpen,
      this.retryCardRefundOpen,
      this.reassignOpen,
    ]) {
      open.set(false);
    }
    this.reassignLoading.set(false);
    this.reassignOptions.set([]);
    this.reassignFailed.set(false);
  }

  /** First read (or a retry): shows the skeleton. */
  protected load(): void {
    this.state.set("loading");
    this.read(true);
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

  /** "Retry refund": asks first, since it sends a real refund attempt to Paymob. */
  protected askRetryCardRefund(): void {
    if (!this.canManage() || !this.view()?.canRetryCardRefund) return;
    this.retryCardRefundOpen.set(true);
  }

  protected confirmRetryCardRefund(): void {
    const paymentId = this.booking()?.payment.card?.paymentId;
    if (paymentId === undefined || this.saving()) return;

    this.details.retryCardRefund(paymentId).subscribe(() => {
      this.retryCardRefundOpen.set(false);
      this.refresh();
    });
  }

  protected askMarkCardRefunded(): void {
    if (!this.canManage() || !this.view()?.canMarkCardRefunded) return;
    this.markCardRefundedOpen.set(true);
  }

  /** The refund was already sent by hand from the Paymob dashboard; this only records it. */
  protected confirmMarkCardRefunded(): void {
    const paymentId = this.booking()?.payment.card?.paymentId;
    if (paymentId === undefined || this.saving()) return;

    this.details.markCardRefunded(paymentId).subscribe(() => {
      this.markCardRefundedOpen.set(false);
      this.refresh();
    });
  }

  protected markCardRefundedMessage(): string {
    const view = this.view();
    return this.translate.instant("CARD_REFUNDS.MARK_MESSAGE", {
      amount: view?.card?.refundAmount ?? "",
      name: view?.customerName ?? "",
      number: view?.number ?? "",
    });
  }

  protected askCancel(): void {
    if (!this.canManage() || !this.view()?.canCancel) return;
    this.cancelOpen.set(true);
  }

  /** "Booking OD-1 — Name — paid EGP 90." and then what cancelling does. */
  protected cancelHint(): string {
    const view = this.view();
    const summary = this.translate.instant("BOOKINGS.DETAILS.CANCEL_SUMMARY", {
      number: view?.number ?? "",
      name: view?.customerName ?? "",
      paid: view?.paid ?? "",
    });
    return `${summary} ${this.translate.instant("BOOKINGS.DETAILS.CANCEL_HINT")}`;
  }

  protected retryRefundMessage(): string {
    const view = this.view();
    return this.translate.instant("CARD_REFUNDS.RETRY_MESSAGE", {
      amount: view?.card?.refundAmount ?? view?.total ?? "",
      name: view?.customerName ?? "",
      number: view?.number ?? "",
    });
  }

  /** `reason` is already trimmed and non-empty (the dialog guarantees it). */
  protected confirmCancel(reason: string): void {
    if (this.saving()) return;

    this.details.cancel(this.id, reason).subscribe((done) => {
      // A failure keeps the dialog, and the reason typed in it, for another try.
      if (done) this.cancelOpen.set(false);
      this.refresh();
    });
  }

  /** Opens the dialog at once and fills it with the branch's other active barbers when they arrive. */
  protected askReassign(): void {
    const booking = this.booking();
    if (!this.canManage() || !this.view()?.canReassign || !booking) return;

    this.reassignOpen.set(true);
    this.loadReassignOptions();
  }

  protected loadReassignOptions(): void {
    const booking = this.booking();
    if (!booking) return;

    this.reassignOptions.set([]);
    this.reassignFailed.set(false);
    this.reassignLoading.set(true);
    this.details.loadReassignOptions(booking).subscribe((barbers) => {
      if (booking.id !== this.id) return;
      this.reassignFailed.set(barbers === null);
      this.reassignOptions.set((barbers ?? []).map((b) => ({ id: b.id, label: b.fullName })));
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

  private messageOf(key: string): string {
    const view = this.view();
    return this.translate.instant(key, {
      number: view?.number ?? "",
      name: view?.customerName ?? "",
      amount: view?.refundAmount ?? "",
      paid: view?.paid ?? "",
    });
  }

  // ── Helpers ──────────────────────────────────────────
  /** Re-read the booking after an action: what the page showed is now out of date. */
  private refresh(): void {
    this.read(false);
  }

  /** An answer that arrives after the page moved to another booking is ignored. */
  private read(initial: boolean): void {
    const id = this.id;
    this.details.getBooking(id).subscribe((result) => {
      if (id === this.id) this.apply(result, initial);
    });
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
        // A dialog kept open after a refusal closes once the server no longer allows it.
        if (!result.booking.actions.canCancel) this.cancelOpen.set(false);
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
    const d = (key: string, params?: object): string => t(`BOOKINGS.DETAILS.${key}`, params);
    const currency = t("SERVICES.CURRENCY");
    const locale = lang === "ar" ? "ar-EG" : "en-US";
    const number = (value: number): string => new Intl.NumberFormat(locale).format(value);
    // "Started" is what someone pressed, not the clock reaching the booked time.
    const started = b.status === BookingStatus.Confirmed && b.startedAt !== null;
    const price = (value: number): string => formatPrice(value, lang, currency);
    const units = { h: t("SERVICES.UNITS.H"), min: t("SERVICES.UNITS.MIN") };
    const otherLang = lang === "ar" ? "en" : "ar";
    const payment = b.payment;

    const endAt = addMinutesToStartAt(b.startAt, b.durationMinutes);
    const from = formatBookingTime(b.startAt, lang);
    const timeRange = endAt ? `${from} – ${formatBookingTime(endAt, lang)}` : from;
    const isToday = bookingDay(b.startAt) === bookingDay(cairoNow());
    const day = isToday ? d("TODAY") : formatBookingDateShort(b.startAt, lang);

    const branch = localizedName(b.branch, lang);
    // A home booking has no chair: what it is takes the chair's place.
    const spot = b.chair
      ? d("CHAIR_NAME", { name: b.chair.name })
      : b.homeAddress
        ? t(bookingTypeKey(b.type))
        : null;

    const usedPoints = payment.pointsUsed > 0;
    const usedCoupon = payment.couponCode !== null || payment.couponDiscount > 0;

    const booked = b.customer.visitsCount + b.customer.noShowCount;
    const missedPct = booked ? (b.customer.noShowCount / booked) * 100 : 0;

    return {
      number: b.bookingNumber,
      date: formatBookingDate(b.startAt, lang),
      schedule: `${day} · ${timeRange}`,
      duration: formatDuration(b.durationMinutes, units, lang),
      statusLabel: t(bookingStatusKey(b.status, started)),
      statusVariant: bookingStatusVariant(b.status, started),
      typeLabel: t(bookingTypeKey(b.type)),
      typeVariant: bookingTypeVariant(b.type),
      steps: this.stepsOf(b),
      alert: this.alertOf(b, lang, price),

      branchId: b.branch.id,
      branch,
      spot,
      hasChair: b.chair !== null,
      homeAddress: b.homeAddress,
      homeNotes: b.homeAddressNotes,
      mapUrl: b.homeLocation
        ? `https://maps.google.com/?q=${b.homeLocation.latitude},${b.homeLocation.longitude}`
        : null,
      barber: b.barber.fullName,
      rating:
        b.barber.averageRating === null
          ? null
          : new Intl.NumberFormat(locale, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            }).format(b.barber.averageRating),

      servicesCount:
        b.items.length === 1
          ? d("SERVICES_COUNT_ONE")
          : d("SERVICES_COUNT", { count: number(b.items.length) }),
      items: b.items.map((i) => {
        const name = localizedItemName(i, lang);
        const otherName = localizedItemName(i, otherLang);
        return {
          name,
          otherName: otherName === name ? null : otherName,
          duration: formatDuration(i.durationMinutes, units, lang),
          price: price(i.price),
        };
      }),
      subtotal: price(payment.subtotal),
      couponDiscount: usedCoupon ? `−${price(payment.couponDiscount)}` : null,
      couponCode: payment.couponCode,
      pointsDiscount: usedPoints ? `−${price(payment.pointsDiscount)}` : null,
      pointsCount: number(payment.pointsUsed),
      pointsNote: this.pointsNoteOf(b, number),
      totalLabel: d("TOTAL_PAID"),
      total: price(payment.totalPrice),
      methodLabel: t(paymentMethodKey(payment.method)),
      paid: isPointsPayment(payment.method)
        ? t("BOOKINGS.PAID_WITH_POINTS")
        : d("PAID_AMOUNT", { amount: price(payment.totalPrice) }),

      customerId: b.customer.id,
      customerName: b.customer.fullName,
      customerPhone: b.customer.phoneNumber,
      attendance: d(b.customer.visitsCount === 1 ? "VISITS_NO_SHOWS_ONE" : "VISITS_NO_SHOWS", {
        visits: number(b.customer.visitsCount),
        missed: number(b.customer.noShowCount),
      }),
      keptPct: booked ? 100 - missedPct : 0,
      missedPct,

      card: payment.card
        ? {
            title: d(payment.method === PaymentMethod.Wallet ? "WALLET_PAYMENT" : "CARD_PAYMENT"),
            rowLabel: t(paymentMethodKey(payment.method)),
            cardLabel: `${payment.card.cardBrand} •••• ${payment.card.cardLast4}`,
            statusLabel: t(cardPaymentStatusKey(payment.card.status)),
            statusVariant: cardPaymentStatusVariant(payment.card.status),
            failureMessage: payment.card.failureMessage,
            refundAmount:
              payment.card.refundAmount === null ? null : price(payment.card.refundAmount),
            reference: payment.card.reference,
            // a failed refund that staff must do from the Paymob dashboard
            manualRefund:
              payment.card.status === CardPaymentStatus.RefundFailed &&
              !b.actions.canRetryCardRefund &&
              b.actions.canMarkCardRefunded,
          }
        : null,
      refundAmount: b.refund ? price(b.refund.amount) : null,

      canStart: b.actions.canStart,
      canEnd: b.actions.canComplete,
      canNoShow: b.actions.canNoShow,
      canCancel: b.actions.canCancel,
      canReassign: b.actions.canReassign,
      // Upcoming and not startable yet: say when the button comes.
      showStartHint:
        b.status === BookingStatus.Confirmed &&
        !started &&
        !b.actions.canStart &&
        !b.actions.canComplete,
      canRetryCardRefund: b.actions.canRetryCardRefund,
      canMarkCardRefunded: b.actions.canMarkCardRefunded,
    };
  }

  /** Where the booking is in its life; none when it ended another way (the alert says how). */
  private stepsOf(b: BookingDetails): BookingStep[] {
    const at: Partial<Record<BookingStatus, (typeof STEPS)[number]>> = {
      [BookingStatus.Confirmed]: b.startedAt !== null ? "IN_PROGRESS" : "CONFIRMED",
      [BookingStatus.Completed]: "COMPLETED",
    };
    const current = at[b.status];
    if (!current) return [];

    const keys = STEPS;
    const index = keys.indexOf(current);
    const reached = current === "COMPLETED" ? "finished" : "current";
    return keys.map((key, i) => ({
      label: this.translate.instant(`BOOKINGS.DETAILS.STEP.${key}`),
      state: i < index ? "done" : i > index ? "todo" : reached,
    }));
  }

  /** What happened to a booking that ended (or paused) another way, why, and the refund it owes. */
  private alertOf(
    b: BookingDetails,
    lang: string,
    price: (value: number) => string,
  ): BookingAlert | null {
    const d = (key: string, params?: object): string =>
      this.translate.instant(`BOOKINGS.DETAILS.${key}`, params);
    const { cancellation, refund } = b;
    let alert: Omit<BookingAlert, "rows">;

    switch (b.status) {
      case BookingStatus.Cancelled:
        alert = {
          tone: "danger",
          icon: "pi pi-times-circle",
          title: !cancellation
            ? this.translate.instant(bookingStatusKey(b.status))
            : cancellation.cancelledByBranch
              ? d("BANNER_CANCELLED_BRANCH", { name: cancellation.cancelledByName ?? "" })
              : d("BANNER_CANCELLED_CUSTOMER"),
          text: null,
        };
        break;
      case BookingStatus.NoShow:
        alert = {
          tone: "warning",
          icon: "pi pi-user-minus",
          title: d("BANNER_NO_SHOW"),
          text: d("BANNER_NO_SHOW_TEXT"),
        };
        break;
      default:
        return null;
    }

    const rows: BookingAlert["rows"] = [];
    if (cancellation) {
      rows.push({
        label: d("CANCELLED_AT"),
        value: formatCairoDateTime(cancellation.cancelledAt, lang),
      });
      if (cancellation.cancelledByBranch && cancellation.note) {
        rows.push({ label: d("CANCEL_NOTE"), value: cancellation.note });
      } else if (!cancellation.cancelledByBranch && cancellation.reason !== null) {
        rows.push({
          label: d("CANCEL_REASON"),
          value: this.translate.instant(cancelReasonKey(cancellation.reason)),
        });
      }
    }
    if (refund) {
      const fee =
        refund.feeAmount === null ? "" : ` (${d("REFUND_FEE")}: ${price(refund.feeAmount)})`;
      // The card already says it failed: "waiting" beside it would contradict it.
      const failed =
        refund.status === RefundStatus.Waiting &&
        b.payment.card?.status === CardPaymentStatus.RefundFailed;
      rows.push({
        label: this.translate.instant(
          failed
            ? cardPaymentStatusKey(CardPaymentStatus.RefundFailed)
            : refundStatusKey(refund.status),
        ),
        value: `${price(refund.amount)}${fee}`,
      });
    }
    return { ...alert, rows };
  }

  /**
   * The backend handles the points by itself: a cancel gives them back, a missed booking keeps them. Say so, so nobody wonders what is owed.
   */
  private pointsNoteOf(b: BookingDetails, number: (value: number) => string): string | null {
    if (b.payment.pointsUsed <= 0) return null;
    const points = this.translate.instant("BOOKINGS.DETAILS.POINTS_COUNT", {
      count: number(b.payment.pointsUsed),
    });
    switch (b.status) {
      case BookingStatus.Cancelled:
        return this.translate.instant("BOOKINGS.DETAILS.POINTS_RETURNED", { points });
      case BookingStatus.NoShow:
        return this.translate.instant("BOOKINGS.DETAILS.POINTS_KEPT", { points });
      default:
        return null;
    }
  }
}
