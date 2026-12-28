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
import { AuthService } from "../../../auth/service/auth.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import {
  DataTableCardDirective,
  DataTableColumnDirective,
  DataTableComponent,
} from "@shared/components/data-table/data-table.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import {
  FilterOption,
  FilterSelectComponent,
} from "@shared/components/filter-select/filter-select.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { formatCairoDateTime } from "@shared/utils/booking-dates.util";
import { localizedName } from "@shared/utils/localized-name.util";
import { formatCount, formatPrice } from "@shared/utils/price.util";

import { CardRefundRow } from "../../model/card-refund-view.model";
import { FailedCardRefund } from "../../model/card-refund.model";
import { paymentMethodIcon, paymentMethodKey } from "../../../bookings/utils/booking-labels.util";
import { CardRefundsService } from "../../service/card-refunds.service";

/**
 * "Failed refunds" (`/main/bookings/card-refunds`) — card and wallet refunds Paymob couldn't send
 * automatically, across every branch by default. Each row offers "Retry refund" (tries Paymob
 * again) or "Refunded from Paymob" (records a refund already sent by hand from the dashboard) —
 * both behind a confirm dialog, since both touch real money. A wallet that can only be refunded
 * from the Paymob dashboard (`manualRefundOnly`) has no "Retry refund": the row shows the
 * reference to search for there.
 *
 * The service reloads the list itself once either action resolves (success or failure): a row's
 * refund either just succeeded (it leaves the list) or the row was already out of date.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-card-refunds",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    PageHeaderComponent,
    FilterSelectComponent,
    DataTableComponent,
    DataTableColumnDirective,
    DataTableCardDirective,
    FailedStateComponent,
    AppButtonComponent,
    ConfirmModalComponent,
  ],
  templateUrl: "./card-refunds.html",
  styleUrl: "./card-refunds.scss",
})
export class CardRefundsPage implements OnInit {
  private readonly service = inject(CardRefundsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly auth = inject(AuthService);

  /** Retrying or recording a refund is money: `Booking.Manage`, as on the booking's page. */
  protected readonly canManage = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Booking.Manage),
  );

  protected readonly rows = this.service.rows;
  protected readonly meta = this.service.meta;
  protected readonly branches = this.service.branches;
  protected readonly loading = this.service.loading;
  protected readonly branchesLoading = this.service.branchesLoading;
  protected readonly hasError = this.service.hasError;
  protected readonly branchId = this.service.branchId;
  protected readonly counters = this.service.counters;

  protected readonly busy = computed(() => this.loading() || this.branchesLoading());

  protected readonly branchOptions = computed<FilterOption[]>(() => {
    const lang = this.language.currentLang();
    return [
      { value: "", label: this.translate.instant("CARD_REFUNDS.ALL_BRANCHES") },
      ...this.branches().map((b) => ({ value: String(b.id), label: localizedName(b, lang) })),
    ];
  });

  protected readonly branchValue = computed(() => {
    const id = this.branchId();
    return id === undefined ? "" : String(id);
  });

  /** The branch column repeats what the filter above already says once one branch is chosen. */
  protected readonly showBranchColumn = computed(() => this.branchId() === undefined);

  protected readonly tableRows = computed<CardRefundRow[]>(() => {
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    return this.rows().map((r) => this.toRow(r, lang, currency));
  });

  /** The pending amount alone, formatted — the headline figure of the banner. */
  protected readonly totalOwedAmountText = computed(() => {
    const c = this.counters();
    if (!c) return "";
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    return formatPrice(c.amount, lang, currency);
  });

  /** Nothing owed: no red banner to worry about. */
  protected readonly hasOwed = computed(() => (this.counters()?.count ?? 0) > 0);

  /** `CARD_REFUNDS.*` key stem of the empty list: a quiet branch says so, not "all went through". */
  protected readonly emptyKey = computed(() =>
    this.branchId() === undefined ? "EMPTY" : "NO_RESULTS",
  );

  /** "N cases" — the badge beside the headline figure. */
  protected readonly totalOwedCasesText = computed(() => {
    const c = this.counters();
    if (!c) return "";
    return this.translate.instant("CARD_REFUNDS.TOTAL_OWED_CASES", {
      count: formatCount(c.count, this.language.currentLang()),
    });
  });

  protected readonly announcement = computed(() => {
    const meta = this.meta();
    if (this.loading() || this.hasError() || meta === null) return "";
    this.language.currentLang();
    return this.translate.instant(
      meta.totalCount === 0 ? "CARD_REFUNDS.RESULTS_NONE" : "CARD_REFUNDS.RESULTS",
      { count: this.rows().length, total: meta.totalCount },
    );
  });

  /** The row whose "Refunded from Paymob" confirm dialog is open, or `null`. */
  protected readonly markTarget = signal<CardRefundRow | null>(null);
  /** The row whose "Retry refund" confirm dialog is open, or `null`. */
  protected readonly retryTarget = signal<CardRefundRow | null>(null);

  ngOnInit(): void {
    // The Overview links here for the branch it shows.
    const branchId = Number(this.route.snapshot.queryParamMap.get("branchId"));
    this.service.initialize(Number.isInteger(branchId) && branchId > 0 ? branchId : undefined);
  }

  protected onBranch(value: string): void {
    this.service.selectBranch(value === "" ? undefined : Number(value));
  }

  protected onPage(page: number): void {
    this.service.setPage(page);
  }

  protected reload(): void {
    this.service.load();
  }

  protected isPending(row: CardRefundRow): boolean {
    return this.service.isPending(row.paymentId);
  }

  protected askRetry(row: CardRefundRow): void {
    if (!this.canManage()) return;
    this.retryTarget.set(row);
  }

  protected cancelRetry(): void {
    this.retryTarget.set(null);
  }

  protected confirmRetry(): void {
    const row = this.retryTarget();
    if (!row) return;
    this.service.retry(row.paymentId).subscribe(() => this.retryTarget.set(null));
  }

  protected askMarkRefunded(row: CardRefundRow): void {
    if (!this.canManage()) return;
    this.markTarget.set(row);
  }

  protected cancelMarkRefunded(): void {
    this.markTarget.set(null);
  }

  protected confirmMarkRefunded(): void {
    const row = this.markTarget();
    if (!row) return;
    this.service.markRefunded(row.paymentId).subscribe(() => this.markTarget.set(null));
  }

  protected retryMessage(): string {
    const row = this.retryTarget();
    if (!row) return "";
    return this.translate.instant("CARD_REFUNDS.RETRY_MESSAGE", {
      amount: row.amount,
      name: row.customerName,
      number: row.bookingNumber,
    });
  }

  protected markMessage(): string {
    const row = this.markTarget();
    if (!row) return "";
    return this.translate.instant("CARD_REFUNDS.MARK_MESSAGE", {
      amount: row.amount,
      name: row.customerName,
      number: row.bookingNumber,
    });
  }

  protected openBooking(row: CardRefundRow): void {
    if (!row.canOpenBooking) return;
    this.router.navigate(["/main/bookings", row.bookingId]);
  }

  private toRow(r: FailedCardRefund, lang: string, currency: string): CardRefundRow {
    return {
      id: r.paymentId,
      paymentId: r.paymentId,
      bookingId: r.bookingId,
      bookingNumber: r.bookingNumber,
      canOpenBooking: r.canOpenBooking,
      branch: localizedName(r.branch, lang),
      customerName: r.customer.fullName,
      customerPhone: r.customer.phoneNumber,
      methodLabel: this.translate.instant(paymentMethodKey(r.paymentMethod)),
      methodIcon: paymentMethodIcon(r.paymentMethod),
      cardLabel: `${r.cardBrand} •••• ${r.cardLast4}`,
      manualRefundOnly: r.manualRefundOnly,
      reference: r.reference,
      amount: formatPrice(r.amount, lang, currency),
      failureMessage: r.failureMessage,
      paidAt: formatCairoDateTime(r.paidAt, lang),
      failedAt: formatCairoDateTime(r.failedAt, lang),
    };
  }
}
