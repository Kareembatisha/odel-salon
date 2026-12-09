import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import {
  FilterOption,
  FilterSelectComponent,
} from "@shared/components/filter-select/filter-select.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { PaginationComponent } from "@shared/components/pagination/pagination.component";
import { SearchInputComponent } from "@shared/components/search-input/search-input.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { SwitchComponent } from "@shared/components/switch/switch.component";
import { TabItem, TabsComponent } from "@shared/components/tabs/tabs.component";
import { TABLE_PAGE_SIZE } from "@shared/model/pagination.constants";
import { AuthService } from "../../../auth/service/auth.service";
import { BranchesService } from "../../../branches/service/branches.service";
import { HideDialogComponent } from "../../components/hide-dialog/hide-dialog.component";
import { RatingStarsComponent } from "../../components/rating-stars/rating-stars.component";
import { REVIEW_NOTE_MAX_LENGTH, ReviewListItem } from "../../model/review.model";
import { ReviewsService } from "../../service/reviews.service";
import { REVIEW_TABS, ReviewTabKey, TAB_COUNT_KEY } from "../../utils/review-tabs.util";

const STARS_OPTIONS = [5, 4, 3, 2, 1];
const TAB_PANEL = "reviews-panel";

/** One review card, formatted once per page and language. */
export interface ReviewCard {
  id: number;
  customerId: number;
  customerName: string;
  bookingId: number;
  bookingNumber: string;
  /** "Oct 18, 2026, 3:20 PM" (Cairo). */
  date: string;
  barberName: string;
  barberRating: number;
  branchName: string;
  branchRating: number;
  barberStarsLabel: string;
  branchStarsLabel: string;
  /** "Haircut · Beard trim". */
  items: string;
  /** The same items one by one — shown as chips. */
  itemList: string[];
  comment: string | null;
  isLowRating: boolean;
  isHidden: boolean;
  /** "Hidden by Mona Samir · Oct 16, 2026" while hidden. */
  hiddenText: string | null;
  /** The internal note, while hidden. */
  hideNote: string | null;
}

/**
 * Reviews screen — every customer review, newest first, with the barber's and the branch's stars,
 * the comment and what was booked. Tabs (All / Visible / Hidden) carry the counts of every tab and
 * follow the filters: branch, barber (once a branch is picked), the barber's stars, low ratings
 * only (the barber or the branch got 2 stars or fewer), and a search over the customer's name and
 * the comment.
 *
 * Reviews are published at once — there is no approval queue. Staff with `Review.Edit` can HIDE
 * reviews (one, or the selected ones, with an optional internal note) and SHOW them again; a hidden
 * review leaves every average and count in the app, and the customer is not told. The note and who
 * hid it are shown on the hidden review.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-reviews-list",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    PageHeaderComponent,
    AppButtonComponent,
    AvatarComponent,
    SearchInputComponent,
    FilterSelectComponent,
    SwitchComponent,
    TabsComponent,
    PaginationComponent,
    SkeletonComponent,
    EmptyStateComponent,
    FailedStateComponent,
    StatusBadgeComponent,
    RatingStarsComponent,
    HideDialogComponent,
  ],
  templateUrl: "./reviews-list.html",
  styleUrl: "./reviews-list.scss",
})
export class ReviewsList implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly reviews = inject(ReviewsService);
  private readonly branchesService = inject(BranchesService);
  private readonly auth = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly meta = this.reviews.meta;
  protected readonly loading = this.reviews.loading;
  protected readonly saving = this.reviews.saving;
  protected readonly hasError = this.reviews.hasError;
  protected readonly filters = this.reviews.filters;
  protected readonly tab = this.reviews.tab;
  protected readonly isFiltered = this.reviews.isFiltered;
  protected readonly panelId = TAB_PANEL;
  protected readonly pageSize = TABLE_PAGE_SIZE;
  protected readonly noteMaxLength = REVIEW_NOTE_MAX_LENGTH;

  protected readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.Review.Edit));
  private readonly canViewCustomers = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Customer.View),
  );
  private readonly canViewBookings = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Booking.View),
  );

  // ── Tabs ─────────────────────────────────────────────
  protected readonly tabs = computed<TabItem[]>(() => {
    this.language.currentLang();
    const counts = this.reviews.summary();
    // Zeros are never shown before the first response (the meta is still null).
    const known = this.meta() !== null;
    return REVIEW_TABS.map((value) => ({
      value,
      label: this.translate.instant(`REVIEWS.TABS.${value.toUpperCase()}`),
      count: known ? counts[TAB_COUNT_KEY[value]] : null,
    }));
  });

  // ── Filters ──────────────────────────────────────────
  private readonly branchList = signal<Array<{ id: number; nameAr: string; nameEn: string }>>([]);

  protected readonly branchOptions = computed<FilterOption[]>(() => [
    { value: "", label: this.translate.instant("REVIEWS.FILTER.ALL_BRANCHES") },
    ...this.branchList().map((b) => ({
      value: String(b.id),
      label: this.language.currentLang() === "ar" ? b.nameAr : b.nameEn,
    })),
  ]);

  /** The barbers of the picked branch; the filter only exists while a branch is picked. */
  protected readonly barberOptions = computed<FilterOption[]>(() => [
    { value: "", label: this.translate.instant("REVIEWS.FILTER.ALL_BARBERS") },
    ...this.reviews.barbers().map((b) => ({ value: String(b.id), label: b.fullName })),
  ]);

  protected readonly starsOptions = computed<FilterOption[]>(() => [
    { value: "", label: this.translate.instant("REVIEWS.FILTER.ANY_STARS") },
    ...STARS_OPTIONS.map((n) => ({
      value: String(n),
      label: this.translate.instant("REVIEWS.FILTER.STARS", { count: n }),
    })),
  ]);

  // ── Cards ────────────────────────────────────────────
  protected readonly cards = computed<ReviewCard[]>(() => {
    const lang = this.language.currentLang();
    return this.reviews.reviews().map((r) => this.toCard(r, lang));
  });

  // ── Selection ────────────────────────────────────────
  protected readonly selection = signal<number[]>([]);
  protected readonly allSelected = computed(
    () => this.cards().length > 0 && this.cards().every((c) => this.selection().includes(c.id)),
  );

  // ── Hide dialog ──────────────────────────────────────
  /** The ids waiting for a note in the dialog; empty = closed. */
  protected readonly hideTargets = signal<number[]>([]);
  protected readonly hideTitle = computed(() =>
    this.translate.instant(
      this.hideTargets().length > 1 ? "REVIEWS.HIDE.TITLE_MANY" : "REVIEWS.HIDE.TITLE_ONE",
      { count: this.hideTargets().length },
    ),
  );

  ngOnInit(): void {
    // Always start on "All" with no filters, even if the (root-provided) service remembers an earlier visit.
    this.selection.set([]);
    const params = this.route.snapshot.queryParamMap;
    const branchId = Number(params.get("branchId"));
    this.reviews.initialize({
      branchId: Number.isInteger(branchId) && branchId > 0 ? branchId : undefined,
      lowRatingOnly: params.get("lowRatingOnly") === "true" ? true : undefined,
    });
    this.branchesService.loadOptions().subscribe((list) => this.branchList.set(list));
  }

  // ── Tabs / filtering / paging ────────────────────────
  protected onTab(value: string): void {
    if (!REVIEW_TABS.includes(value as ReviewTabKey)) return;
    this.selection.set([]);
    this.reviews.setTab(value as ReviewTabKey);
  }

  protected onSearch(term: string): void {
    // Ignore emissions that change nothing (e.g. typing then deleting a trailing space).
    if ((term.trim() || undefined) === this.filters().search) return;
    this.selection.set([]);
    this.reviews.setSearch(term);
  }

  protected onBranch(value: string): void {
    this.selection.set([]);
    this.reviews.setBranch(value === "" ? undefined : Number(value));
  }

  protected onBarber(value: string): void {
    this.selection.set([]);
    this.reviews.setBarber(value === "" ? undefined : Number(value));
  }

  protected onStars(value: string): void {
    this.selection.set([]);
    this.reviews.setStars(value === "" ? undefined : Number(value));
  }

  protected onLowOnly(on: boolean): void {
    this.selection.set([]);
    this.reviews.setLowRatingOnly(on);
  }

  protected onPage(page: number): void {
    this.selection.set([]);
    this.reviews.setPage(page);
  }

  protected clearFilters(): void {
    this.selection.set([]);
    this.reviews.clearFilters();
  }

  protected reload(): void {
    this.reviews.load();
  }

  // ── Selection ────────────────────────────────────────
  protected isSelected(id: number): boolean {
    return this.selection().includes(id);
  }

  protected toggleSelected(id: number): void {
    this.selection.update((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]));
  }

  protected toggleAll(): void {
    this.selection.set(this.allSelected() ? [] : this.cards().map((c) => c.id));
  }

  // ── Hide / show ──────────────────────────────────────
  protected askHide(ids: number[]): void {
    if (this.canEdit() && ids.length) this.hideTargets.set(ids);
  }

  protected confirmHide(note: string): void {
    if (!this.canEdit() || this.saving()) return;
    const ids = this.hideTargets();
    this.reviews.hide(ids, note || undefined).subscribe((ok) => {
      if (!ok) return;
      this.hideTargets.set([]);
      this.selection.update((sel) => sel.filter((id) => !ids.includes(id)));
    });
  }

  protected show(ids: number[]): void {
    if (!this.canEdit() || this.saving() || !ids.length) return;
    this.reviews.show(ids).subscribe((ok) => {
      if (ok) this.selection.update((sel) => sel.filter((id) => !ids.includes(id)));
    });
  }

  // ── Template helpers ─────────────────────────────────
  protected customerLink(card: ReviewCard): string[] | null {
    return this.canViewCustomers() ? ["/main/customers", String(card.customerId)] : null;
  }

  protected bookingLink(card: ReviewCard): string[] | null {
    return this.canViewBookings() ? ["/main/bookings", String(card.bookingId)] : null;
  }

  // ── Mapping ──────────────────────────────────────────
  private toCard(r: ReviewListItem, lang: string): ReviewCard {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const locale = lang === "ar" ? "ar-EG" : "en-US";
    const date = (iso: string, withTime: boolean): string =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        ...(withTime ? { timeStyle: "short" } : {}),
        timeZone: "Africa/Cairo",
      }).format(new Date(iso));

    return {
      id: r.id,
      customerId: r.customerId,
      customerName: r.customerName,
      bookingId: r.bookingId,
      bookingNumber: r.bookingNumber,
      date: date(r.createdAt, true),
      barberName: r.barberName,
      barberRating: r.barberRating,
      branchName: lang === "ar" ? r.branchNameAr : r.branchNameEn,
      branchRating: r.branchRating,
      barberStarsLabel: t("REVIEWS.STARS_LABEL", { rating: r.barberRating }),
      branchStarsLabel: t("REVIEWS.STARS_LABEL", { rating: r.branchRating }),
      items: r.items.map((i) => (lang === "ar" ? i.nameAr : i.nameEn)).join(" · "),
      itemList: r.items.map((i) => (lang === "ar" ? i.nameAr : i.nameEn)),
      comment: r.comment,
      isLowRating: r.isLowRating,
      isHidden: r.isHidden,
      hiddenText:
        r.isHidden && r.hiddenAt
          ? t("REVIEWS.HIDDEN_BY", { name: r.hiddenByName ?? "—", date: date(r.hiddenAt, false) })
          : null,
      hideNote: r.isHidden ? r.hideNote : null,
    };
  }
}
