import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, Subscription, catchError, finalize, map, of, tap } from "rxjs";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import { TABLE_PAGE_SIZE } from "@shared/model/pagination.constants";
import { BARBER_REPOSITORY } from "../../barbers/repository/barber.repository";
import { ReviewListItem } from "../model/review.model";
import { REVIEW_REPOSITORY } from "../repository/review.repository";
import { readReviewsSummary, reviewTabValue } from "../utils/review-tabs.util";
import { Filters, ReviewBarberOption, ReviewTabKey } from "../model/review-view.model";

/** Most barbers one branch can list for the barber filter (the API's page-size ceiling). */
const BARBER_OPTIONS_LIMIT = 100;

/**
 * ReviewsService — state of the Reviews screen: the tab (with the counts of every tab), the
 * filters (branch, barber, stars, low ratings only, search), the reviews of the current page
 * (server-side filtering / paging) and the hide / show / dismiss mutations.
 *
 * No branch is required: no `branchId` = every branch. The barber filter only exists while a
 * branch is picked (it lists that branch's barbers) and is dropped when the branch changes.
 * Mutations resolve to a plain `true` / `false`; the service toasts a localized success message,
 * failures were already explained by the error interceptor.
 *
 * Tab counts come from `meta.additionalData` and follow every filter but the tab, so switching tabs
 * never changes the other tabs' numbers.
 */
@Injectable({ providedIn: "root" })
export class ReviewsService {
  private readonly repository = inject(REVIEW_REPOSITORY);
  private readonly barberRepository = inject(BARBER_REPOSITORY);
  private readonly notify = inject(NotificationService);

  private readonly _reviews = signal<ReviewListItem[]>([]);
  private readonly _meta = signal<PaginationMeta | null>(null);
  private readonly _tab = signal<ReviewTabKey>("all");
  private readonly _filters = signal<Filters>({});
  private readonly _page = signal(1);
  private readonly _barbers = signal<ReviewBarberOption[]>([]);
  private readonly _loading = signal(false);
  private readonly _hasError = signal(false);
  /** Mutations in flight. A counter so one finishing can't clear `saving` while another still runs. */
  private readonly pendingMutations = signal(0);

  /** Newest request wins; the id stops an obsolete request's `finalize` clearing `loading`. */
  private inFlight?: Subscription;
  private requestId = 0;
  private barbersRequestId = 0;

  readonly reviews = this._reviews.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly tab = this._tab.asReadonly();
  readonly filters = this._filters.asReadonly();
  readonly page = this._page.asReadonly();
  readonly barbers = this._barbers.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly hasError = this._hasError.asReadonly();
  /** A mutation (hide / show / dismiss) is in flight. */
  readonly saving = computed(() => this.pendingMutations() > 0);
  /** The tab counts. */
  readonly summary = computed(() => readReviewsSummary(this._meta()));
  /** Any filter or search is on (the tab alone isn't one). */
  readonly isFiltered = computed(() => {
    const f = this._filters();
    return (
      f.branchId !== undefined ||
      f.barberId !== undefined ||
      f.stars !== undefined ||
      !!f.lowRatingOnly ||
      !!f.search
    );
  });

  // ----------------------------------------------------------
  // List commands
  // ----------------------------------------------------------

  /** Open the screen on "All", page 1, with no filters — and load it. */
  initialize(preset: Pick<Filters, "branchId" | "lowRatingOnly"> = {}): void {
    this._tab.set("all");
    this._filters.set({ ...preset });
    this._page.set(1);
    this._barbers.set([]);
    this._reviews.set([]);
    this._meta.set(null);
    this.loadBarbers(preset.branchId);
    this.load();
  }

  /**
   * Issue a list request for the current tab + filters + page. Only the latest response may write
   * `reviews` / `meta` or clear `loading`. A failure sets `hasError` but keeps the previous rows.
   */
  load(): void {
    const currentRequest = ++this.requestId;

    this.inFlight?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.inFlight = this.repository
      .getReviews({
        ...this._filters(),
        tab: reviewTabValue(this._tab()),
        pageNumber: this._page(),
        pageSize: TABLE_PAGE_SIZE,
      })
      .pipe(
        catchError(() => {
          this._hasError.set(true);
          return of(null);
        }),
        finalize(() => {
          if (currentRequest === this.requestId) this._loading.set(false);
        }),
      )
      .subscribe((res) => {
        if (!res) return;
        // Handling the last review of the last page leaves it empty: step back to a page that has rows.
        if (!res.data?.length && this._page() > 1) {
          this._page.set(Math.max(1, Math.min(res.meta?.totalPages ?? 1, this._page() - 1)));
          this.load();
          return;
        }
        this._reviews.set(res.data ?? []);
        this._meta.set(res.meta);
      });
  }

  /** Switch the tab and reload from page 1. Clicking the current tab does nothing. */
  setTab(tab: ReviewTabKey): void {
    if (tab === this._tab()) return;
    this._tab.set(tab);
    this._page.set(1);
    this.load();
  }

  /** Apply a search (empty clears it) and reload from page 1. */
  setSearch(search: string | undefined): void {
    this.patchFilters({ search: search?.trim() || undefined });
  }

  /**
   * Filter by branch (`undefined` = every branch). The barber filter belongs to a branch, so it is
   * dropped and, for a branch, the barbers of that branch are loaded.
   */
  setBranch(branchId: number | undefined): void {
    this.patchFilters({ branchId, barberId: undefined });
    this.loadBarbers(branchId);
  }

  setBarber(barberId: number | undefined): void {
    this.patchFilters({ barberId });
  }

  /** Filter by the barber's stars (1 – 5); `undefined` = any. */
  setStars(stars: number | undefined): void {
    this.patchFilters({ stars });
  }

  setLowRatingOnly(on: boolean): void {
    this.patchFilters({ lowRatingOnly: on || undefined });
  }

  /** Jump to a page and reload. The pagination owns the upper bound. */
  setPage(pageNumber: number): void {
    this._page.set(pageNumber);
    this.load();
  }

  /** Back to every filter off (the tab stays). */
  clearFilters(): void {
    this._filters.set({});
    this._barbers.set([]);
    this.barbersRequestId++;
    this._page.set(1);
    this.load();
  }

  // ----------------------------------------------------------
  // Mutations
  // ----------------------------------------------------------

  /** Hide reviews (all-or-nothing) with an optional internal note → `true` on success; reloads the list. */
  hide(ids: number[], note?: string): Observable<boolean> {
    const trimmed = note?.trim();

    return this.mutate(
      this.repository.hideReviews({ ids, ...(trimmed ? { note: trimmed } : {}) }),
      "REVIEWS.HIDDEN",
    ).pipe(tap((ok) => ok && this.load()));
  }

  /** Show hidden reviews again → `true` on success; reloads the list. */
  show(ids: number[]): Observable<boolean> {
    return this.mutate(this.repository.showReviews({ ids }), "REVIEWS.SHOWN").pipe(
      tap((ok) => ok && this.load()),
    );
  }

  /** Keep reviews published and close their reports → `true` on success; reloads the list. */
  dismissReports(ids: number[]): Observable<boolean> {
    return this.mutate(this.repository.dismissReports({ ids }), "REVIEWS.REPORTS.DISMISSED").pipe(
      tap((ok) => ok && this.load()),
    );
  }

  // ----------------------------------------------------------
  // Internals
  // ----------------------------------------------------------

  private patchFilters(patch: Partial<Filters>): void {
    this._filters.update((f) => ({ ...f, ...patch }));
    this._page.set(1);
    this.load();
  }

  /** The barbers of a branch for the barber filter; none without a branch. A stale answer is ignored. */
  private loadBarbers(branchId: number | undefined): void {
    const request = ++this.barbersRequestId;
    this._barbers.set([]);
    if (branchId === undefined) return;

    this.barberRepository
      .getBarbers({ branchId, pageNumber: 1, pageSize: BARBER_OPTIONS_LIMIT })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        if (request !== this.barbersRequestId || !res?.status) return;
        this._barbers.set((res.data ?? []).map((b) => ({ id: b.id, fullName: b.fullName })));
      });
  }

  /**
   * Runs a mutation with the `saving` flag, toasts our own i18n success key (the backend message
   * is English-only) and turns every failure into `false`. A `status: false` body counts as a
   * failure too.
   */
  private mutate(request: Observable<ApiResponse<null>>, successKey: string): Observable<boolean> {
    this.pendingMutations.update((n) => n + 1);

    return request.pipe(
      map((res) => {
        if (!res.status) throw new Error(res.message);
        return true;
      }),
      tap(() => this.notify.success(successKey)),
      catchError(() => of(false)),
      finalize(() => this.pendingMutations.update((n) => n - 1)),
    );
  }
}
