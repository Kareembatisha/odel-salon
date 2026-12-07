import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { Router } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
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
import { SearchInputComponent } from "@shared/components/search-input/search-input.component";
import {
  StatusBadgeComponent,
  StatusBadgeVariant,
} from "@shared/components/status-badge/status-badge.component";
import { TabItem, TabsComponent } from "@shared/components/tabs/tabs.component";
import { AuthService } from "../../../auth/service/auth.service";
import { BranchesService } from "../../../branches/service/branches.service";
import { formatOfferDateRange } from "../../../offers/utils/offer-dates.util";
import { CouponListItem } from "../../model/coupon.model";
import { CouponsService } from "../../service/coupons.service";
import {
  canDeleteCoupon,
  canToggleCoupon,
  couponDateHint,
  couponStatusKey,
  couponStatusVariant,
  couponUsagePercent,
  couponUsageText,
  discountCapText,
  discountText,
  isCouponStopped,
} from "../../utils/coupon-labels.util";
import { COUPON_TABS, CouponTab } from "../../utils/coupon-status.util";

/** One row of the table, formatted once per page and language. */
export interface CouponRow {
  id: number;
  code: string;
  name: string;
  discount: string;
  /** "Up to EGP 50" for a capped percent coupon. */
  cap: string | null;
  /** "Dec 1, 2026 – Dec 31, 2026" or "… – No end" (the card on a narrow screen). */
  dates: string;
  /** "Ends Dec 31, 2026" / "Starts Dec 20, 2026" — shown under the status badge. */
  dateHint: string;
  usage: string;
  usagePercent: number;
  hasLimit: boolean;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  usedCount: number;
  canToggle: boolean;
  stopped: boolean;
  canDelete: boolean;
  source: CouponListItem;
}

/**
 * Coupons screen — a table with status tabs (with the counts of every tab), server-side search and
 * branch filter, row actions (view, edit, stop / resume, delete) and multi-select bulk delete.
 * A row opens the coupon's details; create and edit are full pages.
 *
 * A coupon used by any booking is kept for the history: its row can't be selected and its delete
 * button is disabled ("stop it instead"). Permissions are read lazily (computed), and every action
 * is hidden, not just disabled, when the user lacks it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-coupons-list",
  standalone: true,
  imports: [
    TranslateModule,
    PageHeaderComponent,
    AppButtonComponent,
    SearchInputComponent,
    FilterSelectComponent,
    TabsComponent,
    DataTableComponent,
    DataTableColumnDirective,
    DataTableCardDirective,
    StatusBadgeComponent,
    ConfirmModalComponent,
    FailedStateComponent,
  ],
  templateUrl: "./coupons-list.html",
  styleUrl: "./coupons-list.scss",
})
export class CouponsList implements OnInit {
  private readonly coupons = inject(CouponsService);
  private readonly branchesService = inject(BranchesService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly meta = this.coupons.meta;
  protected readonly loading = this.coupons.loading;
  protected readonly saving = this.coupons.saving;
  protected readonly hasError = this.coupons.hasError;
  protected readonly query = this.coupons.query;
  protected readonly tab = this.coupons.tab;
  protected readonly panelId = "coupons-panel";

  protected readonly canCreate = computed(() => this.auth.hasPermission(PERMISSIONS.Coupon.Create));
  protected readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.Coupon.Edit));
  protected readonly canDelete = computed(() => this.auth.hasPermission(PERMISSIONS.Coupon.Delete));

  // ── Tabs ─────────────────────────────────────────────
  protected readonly tabs = computed<TabItem[]>(() => {
    this.language.currentLang();
    const counts = this.coupons.summary();
    // Zeros are never shown before the first response (the meta is still null).
    const known = this.meta() !== null;
    return COUPON_TABS.map((value) => ({
      value,
      label: this.translate.instant(`COUPONS.TABS.${value.toUpperCase()}`),
      count: known ? counts[value] : null,
    }));
  });

  // ── Filters ──────────────────────────────────────────
  protected readonly branchList = signal<Array<{ id: number; nameAr: string; nameEn: string }>>([]);
  protected readonly branchFilterOptions = computed<FilterOption[]>(() => [
    { value: "", label: this.translate.instant("COUPONS.FILTER.ALL_BRANCHES") },
    ...this.branchList().map((b) => ({
      value: String(b.id),
      label: this.language.currentLang() === "ar" ? b.nameAr : b.nameEn,
    })),
  ]);

  /** Any filter, search or tab applied — decides between the "nothing yet" and "no matches" empty states. */
  protected readonly isFiltered = computed(() => {
    const q = this.query();
    return !!q.search || q.branchId !== undefined || this.tab() !== "all";
  });

  // ── Rows ─────────────────────────────────────────────
  protected readonly rows = computed<CouponRow[]>(() => {
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    return this.coupons.coupons().map((c) => this.toRow(c, lang, currency));
  });
  /** Used coupons can't be deleted: their rows can't be selected. */
  protected readonly lockedIds = computed(() =>
    this.rows()
      .filter((r) => !r.canDelete)
      .map((r) => r.id),
  );

  protected readonly selection = signal<Array<string | number>>([]);

  // ── Delete confirmation ──────────────────────────────
  protected readonly pendingDelete = signal<CouponRow[]>([]);
  protected readonly deleteMessage = computed(() => {
    const items = this.pendingDelete();
    if (!items.length) return "";
    return items.length === 1
      ? this.translate.instant("COUPONS.DELETE.MESSAGE_ONE", { code: items[0].code })
      : this.translate.instant("COUPONS.DELETE.MESSAGE_MANY", { count: items.length });
  });

  ngOnInit(): void {
    // Always start on "All", page 1, with no filters, even if the (root-provided) service remembers an earlier visit.
    this.selection.set([]);
    this.coupons.initialize();
    this.branchesService.loadOptions().subscribe((list) => this.branchList.set(list));
  }

  // ── Tabs / filtering / paging ────────────────────────
  protected onTab(value: string): void {
    if (!COUPON_TABS.includes(value as CouponTab)) return;
    this.selection.set([]);
    this.coupons.setTab(value as CouponTab);
  }

  protected onSearch(term: string): void {
    // Ignore emissions that change nothing (e.g. typing then deleting a trailing space).
    if ((term || undefined) === this.query().search) return;
    this.selection.set([]);
    this.coupons.setSearch(term || undefined);
  }

  protected onBranchFilter(value: string): void {
    this.selection.set([]);
    this.coupons.setBranch(value === "" ? undefined : Number(value));
  }

  protected onPage(page: number): void {
    this.selection.set([]);
    this.coupons.setPage(page);
  }

  protected reload(): void {
    this.coupons.load();
  }

  // ── Navigation ───────────────────────────────────────
  protected openDetails(row: CouponRow): void {
    void this.router.navigate(["/main/coupons", row.id]);
  }

  // ── Stop / resume ────────────────────────────────────
  protected toggle(row: CouponRow): void {
    if (!this.canEdit() || this.saving() || !row.canToggle) return;
    this.coupons.toggleStatus(row.source).subscribe();
  }

  // ── Delete ───────────────────────────────────────────
  protected askDelete(row: CouponRow): void {
    if (!this.canDelete() || !row.canDelete) return;
    this.pendingDelete.set([row]);
  }

  protected askBulkDelete(): void {
    if (!this.canDelete()) return;
    const ids = this.selection();
    this.pendingDelete.set(this.rows().filter((r) => ids.includes(r.id) && r.canDelete));
  }

  protected confirmDelete(): void {
    if (!this.canDelete() || this.saving()) return;
    const ids = this.pendingDelete().map((r) => r.id);
    this.coupons.remove(ids).subscribe((ok) => {
      if (ok) {
        this.pendingDelete.set([]);
        // Only the rows that were just deleted leave the selection.
        this.selection.update((sel) => sel.filter((id) => !ids.includes(Number(id))));
      }
    });
  }

  // ── Mapping ──────────────────────────────────────────
  private toRow(c: CouponListItem, lang: string, currency: string): CouponRow {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);

    return {
      id: c.id,
      code: c.code,
      name: lang === "ar" ? c.nameAr : c.nameEn,
      discount: discountText(c, lang, currency),
      cap: discountCapText(c, lang, currency, t),
      dates: formatOfferDateRange(c.startDate, c.endDate, lang, t("COUPONS.NO_END")),
      dateHint: couponDateHint(c, lang, t),
      usage: couponUsageText(c, lang, t("COUPONS.NO_LIMIT")),
      usagePercent: couponUsagePercent(c),
      hasLimit: c.usageLimit !== null,
      statusLabel: t(couponStatusKey(c.status)),
      statusVariant: couponStatusVariant(c.status),
      usedCount: c.usedCount,
      canToggle: canToggleCoupon(c),
      stopped: isCouponStopped(c),
      canDelete: canDeleteCoupon(c),
      source: c,
    };
  }
}
