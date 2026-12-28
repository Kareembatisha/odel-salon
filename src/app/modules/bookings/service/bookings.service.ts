import { Injectable, computed, inject, signal } from "@angular/core";
import { Subscription, catchError, finalize, map, of } from "rxjs";

import { PaginationMeta } from "@shared/model/api_response.model";
import { BARBER_REPOSITORY } from "../../barbers/repository/barber.repository";

import { defaultBranch, readLastBranch, writeLastBranch } from "@shared/utils/branch-choice.util";
import { BranchesService } from "../../branches/service/branches.service";
import { OverviewCountersService } from "../../dashboard/service/overview-counters.service";
import { BookingListItem, BookingTab, BookingsQuery } from "../model/booking.model";
import { BOOKING_REPOSITORY } from "../repository/booking.repository";
import { readBookingCounters } from "../utils/booking-counters.util";
import {
  BookingBarberOption,
  BookingBranchOption,
  BookingFilters,
  BookingsPreset,
} from "../model/booking-view.model";

// ============================================================
// Types and constants
// ============================================================

/** The API's default page size. */
export const BOOKINGS_PAGE_SIZE = 20;

/** Most barbers one branch can list for the barber filter (the API's page-size ceiling). */
const BARBER_OPTIONS_LIMIT = 100;

// ============================================================
// Service
// ============================================================

/**
 * State of the Bookings list (`/main/bookings`).
 *
 * The list belongs to ONE branch — the counters ("Today", "Refund waiting") are the selected
 * branch's — so, like Offers and the barbers schedule, {@link initialize} selects the first (oldest) branch
 * by default and there is no "all branches" view.
 *
 * Every filter change reloads from page 1 (a filter that shrinks the result could otherwise strand
 * the user on a page that no longer exists). Only the latest response may write the rows, so a slow,
 * stale response can't overwrite fresh results; a failure keeps the previous rows and sets `hasError`.
 *
 * The counters come with every response (`meta.additionalData`) and don't depend on the other
 * filters, so they stay put while the user filters. They are `null` until a response brought them
 * (never a misleading 0).
 *
 * One customer's bookings (the "All bookings" link of the customer profile) are the exception to
 * "one branch": with a `customerId` the list covers every branch the customer booked in, the branch
 * is not sent, and the counters narrow to that customer. {@link clearCustomer} goes back to the
 * selected branch.
 */
@Injectable({ providedIn: "root" })
export class BookingsService {
  private readonly repository = inject(BOOKING_REPOSITORY);
  private readonly barberRepository = inject(BARBER_REPOSITORY);
  private readonly branchesService = inject(BranchesService);
  private readonly sidebarCounters = inject(OverviewCountersService);

  private readonly _bookings = signal<BookingListItem[]>([]);
  private readonly _meta = signal<PaginationMeta | null>(null);
  private readonly _query = signal<BookingsQuery>(this.freshQuery());
  private readonly _branches = signal<BookingBranchOption[]>([]);
  private readonly _branchId = signal<number | null>(readLastBranch());
  private readonly _barbers = signal<BookingBarberOption[]>([]);
  private readonly _loading = signal(false);
  private readonly _branchesLoading = signal(false);
  private readonly _hasError = signal(false);

  /** In-flight list request — a newer one cancels it. Paired with {@link requestId}. */
  private inFlight?: Subscription;
  private requestId = 0;
  /** Bumped on every barber-options request, so a slow answer for a branch that was left is dropped. */
  private barbersRequestId = 0;

  // ----------------------------------------------------------
  // Public read-only state
  // ----------------------------------------------------------

  readonly bookings = this._bookings.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly query = this._query.asReadonly();
  readonly branches = this._branches.asReadonly();
  readonly branchId = this._branchId.asReadonly();
  /** Barbers of the selected branch (empty until they load). */
  readonly barbers = this._barbers.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly branchesLoading = this._branchesLoading.asReadonly();
  readonly hasError = this._hasError.asReadonly();

  readonly tab = computed(() => this._query().tab ?? BookingTab.All);
  /** Set while the list shows one customer's bookings (all branches). */
  readonly customerId = computed(() => this._query().customerId);
  /** Set while the list shows the bookings made with one coupon (all branches). */
  readonly couponId = computed(() => this._query().couponId);
  readonly totalCount = computed(() => this._meta()?.totalCount ?? 0);

  /** "Today" and "Refund waiting" of the selected branch; `null` before the first response. */
  readonly counters = computed(() => {
    const meta = this._meta();
    return meta === null ? null : readBookingCounters(meta);
  });

  /** Branches finished loading and there is none: nothing to select, nothing to list. */
  readonly noBranches = computed(
    () =>
      !this._branchesLoading() &&
      this._branches().length === 0 &&
      this._branchId() === null &&
      this.customerId() === undefined &&
      this.couponId() === undefined,
  );

  // ----------------------------------------------------------
  // Loading
  // ----------------------------------------------------------

  /**
   * Called every time the page opens. The tab, search, filters and paging are RESET, except when
   * coming back from a booking's details (`keep`), which shows the list as it was left. The selected
   * branch is always kept. Then it loads the branch options once, falls back
   * to the oldest branch when the selected one is gone, and loads its barbers and bookings.
   *
   * With a `customerId` the list shows that customer's bookings instead (all branches); with a
   * `couponId`, the bookings made with that coupon (all branches too).
   */
  initialize(
    customerId?: number,
    couponId?: number,
    preset?: BookingsPreset,
    keep = false,
  ): void {
    // The breadcrumb carries no `?customerId=` / `?couponId=`: none means "the same list".
    const q = this._query();
    const sameList =
      (customerId === undefined || customerId === q.customerId) &&
      (couponId === undefined || couponId === q.couponId);
    if (keep && sameList) {
      this.presetBranchId = undefined;
    } else {
      this.presetBranchId = preset?.branchId;
      this.resetFilters(customerId, couponId, preset);
    }

    // Asked on every visit: BranchesService caches the answer until a branch is added, edited or deleted.
    this._branchesLoading.set(true);
    this.branchesService
      .loadOptions()
      .pipe(finalize(() => this._branchesLoading.set(false)))
      .subscribe((options) => {
        // The Branches API lists newest first; the selector reads oldest first.
        this._branches.set([...options].sort((a, b) => a.id - b.id));
        this.ensureBranchAndLoad();
      });
  }

  /**
   * Request a page of the selected branch's bookings (or of the customer's, in every branch).
   * Does nothing until a branch is selected, unless a customer is.
   */
  load(): void {
    const { customerId, couponId } = this._query();
    const scoped = customerId !== undefined || couponId !== undefined;
    const branchId = scoped ? undefined : this._branchId();
    if (branchId === null) return;

    const currentRequest = ++this.requestId;

    this.inFlight?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.inFlight = this.repository
      .getBookings({ ...this._query(), branchId })
      .pipe(
        map((res) => {
          if (!res.status) throw new Error(res.message);
          return res;
        }),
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
        this._bookings.set(res.data ?? []);
        this._meta.set(res.meta);
      });
  }

  /**
   * Fetch the page on screen again without the skeleton, because something changed on the server (a
   * live alert, a reconnect, the tab coming back). A failure is silent: the rows stay as they were.
   */
  refresh(): void {
    // The first load, or one the user asked for, is still running: ask again so it is not older news.
    if (this._loading()) {
      this.load();
      return;
    }
    const { customerId, couponId } = this._query();
    const scoped = customerId !== undefined || couponId !== undefined;
    const branchId = scoped ? undefined : this._branchId();
    if (branchId === null) return;

    this.requestId++;
    this.inFlight?.unsubscribe();
    this.inFlight = this.repository
      .getBookings({ ...this._query(), branchId })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        if (!res?.status) return;
        this._bookings.set(res.data ?? []);
        this._meta.set(res.meta);
        this._hasError.set(false);
      });
  }

  // ----------------------------------------------------------
  // Commands
  // ----------------------------------------------------------

  /**
   * Show another branch. Its bookings, counters and barbers replace the old ones; the barber filter
   * is cleared (that barber belongs to the branch that was left) while the other filters stay.
   */
  selectBranch(branchId: number): void {
    if (branchId === this._branchId()) return;

    this._branchId.set(branchId);
    this._query.update((q) => ({ ...q, barberId: undefined, pageNumber: 1 }));
    this.resetResults();
    this.rememberBranch(branchId);
    this.loadBarbers(branchId);
    this.load();
  }

  /** Apply filter changes and reload from page 1. Pass `undefined` to clear a filter. */
  setFilters(filters: BookingFilters): void {
    this._query.update((q) => ({ ...q, ...filters, pageNumber: 1 }));
    this.load();
  }

  setTab(tab: BookingTab): void {
    this.setFilters({ tab });
  }

  /** Jump to a page and reload. The pager owns the upper bound. */
  setPage(pageNumber: number): void {
    this._query.update((q) => ({ ...q, pageNumber }));
    this.load();
  }

  /** Back to the plain list: tab All, no filters, page 1 (a customer's list stays that customer's). */
  clearFilters(): void {
    const { customerId, couponId } = this._query();
    this._query.set(this.freshQuery(customerId, couponId));
    this.load();
  }

  /** Leave one coupon's bookings: back to the selected branch's list, from page 1. */
  clearCoupon(): void {
    this._query.update((q) => ({ ...q, couponId: undefined, barberId: undefined, pageNumber: 1 }));
    this.resetResults();
    this.load();
  }

  /** Leave one customer's bookings: back to the selected branch's list, from page 1. */
  clearCustomer(): void {
    this._query.update((q) => ({
      ...q,
      customerId: undefined,
      barberId: undefined,
      pageNumber: 1,
    }));
    this.resetResults();
    this.load();
  }

  // ----------------------------------------------------------
  // Private
  // ----------------------------------------------------------

  private freshQuery(
    customerId?: number,
    couponId?: number,
    preset?: BookingsPreset,
  ): BookingsQuery {
    return {
      pageNumber: 1,
      pageSize: BOOKINGS_PAGE_SIZE,
      tab: preset?.tab ?? BookingTab.All,
      customerId,
      couponId,
      statuses: preset?.statuses,
      type: preset?.type,
      barberId: preset?.barberId,
    };
  }

  /** Tab All, no filters, page 1. Rows loaded under the old filters go too, so they don't show under empty widgets. */
  /** The branch a link asked for; consumed by the next {@link ensureBranchAndLoad}. */
  private presetBranchId: number | undefined;

  private resetFilters(customerId?: number, couponId?: number, preset?: BookingsPreset): void {
    const q = this._query();
    const wasFiltered =
      q.customerId !== customerId ||
      q.couponId !== couponId ||
      q.pageNumber !== 1 ||
      (q.tab ?? BookingTab.All) !== BookingTab.All ||
      q.barberId !== undefined ||
      q.type !== undefined ||
      !!q.statuses?.length ||
      !!q.dateFrom ||
      !!q.dateTo ||
      !!q.paymentMethods?.length ||
      !!q.search;

    this._query.set(this.freshQuery(customerId, couponId, preset));
    // Only then: an unfiltered list can stay on screen while it refreshes, instead of flashing empty.
    if (wasFiltered) this._bookings.set([]);
  }

  /** Keep the picked branch if it still exists, otherwise take the default; then load. */
  private ensureBranchAndLoad(): void {
    const options = this._branches();

    // Another page may have picked a branch since this service was last on screen.
    const stored = readLastBranch();
    if (stored !== null && stored !== this._branchId() && options.some((b) => b.id === stored)) {
      this._branchId.set(stored);
      this._query.update((q) => ({ ...q, barberId: undefined, pageNumber: 1 }));
      this.resetResults();
    }

    // A link can ask for a branch (the Overview does): take it once, if it exists.
    const wanted = this.presetBranchId;
    this.presetBranchId = undefined;
    if (
      wanted !== undefined &&
      wanted !== this._branchId() &&
      options.some((b) => b.id === wanted)
    ) {
      this._branchId.set(wanted);
      // The barber a link asked for belongs to the branch it asked for.
      this._query.update((q) => ({ ...q, pageNumber: 1 }));
      this.resetResults();
    }

    const current = this._branchId();

    if (current === null || !options.some((b) => b.id === current)) {
      // The first branch of a visit keeps the link's barber when the link named this branch.
      const fallback = defaultBranch(options)?.id;
      const keep = wanted !== undefined && wanted === fallback;
      this._branchId.set(fallback ?? null);
      this._query.update((q) => ({ ...q, barberId: keep ? q.barberId : undefined, pageNumber: 1 }));
      this.resetResults();
    }

    const branchId = this._branchId();
    if (branchId === null) {
      // No branch to select, but one customer's (or one coupon's) bookings need none.
      const { customerId, couponId } = this._query();
      if (customerId !== undefined || couponId !== undefined) this.load();
      else this._loading.set(false);
      return;
    }

    this.rememberBranch(branchId);
    this.loadBarbers(branchId);
    this.load();
  }

  /** Kept for the next reload; the sidebar badges follow the branch on screen. */
  private rememberBranch(branchId: number): void {
    writeLastBranch(branchId);
    this.sidebarCounters.setBranch(branchId);
  }

  /** Rows and counters of the branch that was left must not show under the new one. */
  private resetResults(): void {
    this._bookings.set([]);
    this._meta.set(null);
  }

  private loadBarbers(branchId: number): void {
    const request = ++this.barbersRequestId;
    this._barbers.set([]);

    this.barberRepository
      .getBarbers({ branchId, pageNumber: 1, pageSize: BARBER_OPTIONS_LIMIT })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        if (request !== this.barbersRequestId || !res?.status) return;
        this._barbers.set((res.data ?? []).map((b) => ({ id: b.id, fullName: b.fullName })));
      });
  }
}
