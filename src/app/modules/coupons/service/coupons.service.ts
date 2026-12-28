import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, Subscription, catchError, finalize, map, of, tap } from "rxjs";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import { TABLE_PAGE_SIZE } from "@shared/model/pagination.constants";
import {
  CouponDetails,
  CouponListItem,
  CreateCouponPayload,
  DeleteCouponsRequest,
  UpdateCouponPayload,
} from "../model/coupon.model";
import { COUPON_REPOSITORY } from "../repository/coupon.repository";
import { isCouponStopped } from "../utils/coupon-labels.util";
import { readCouponsSummary, statusesForTab } from "../utils/coupon-status.util";
import { CouponTab, ListQuery } from "../model/coupon-view.model";

/**
 * CouponsService — state of the Coupons screen: the status tab (with the counts of every tab),
 * the search and branch filters, the coupons of the current page (server-side search / paging)
 * and every coupon mutation, including stop / resume.
 *
 * Unlike Offers, the API does NOT need a branch: no `branchId` = every branch, so there is no
 * "first branch" selection. Mutations resolve to a plain result (`id` / `true` on success, `null`
 * / `false` on failure); the service toasts a localized success message, failures were already
 * explained by the error interceptor.
 *
 * Tabs: All = no `statuses`; Active = [0]; Scheduled = [1]; Ended = [2, 3]; Stopped = [4]. The
 * tab counts come from `meta.additionalData`; they follow the branch filter, not search or tab.
 */
@Injectable({ providedIn: "root" })
export class CouponsService {
  private readonly repository = inject(COUPON_REPOSITORY);
  private readonly notify = inject(NotificationService);

  private readonly _coupons = signal<CouponListItem[]>([]);
  private readonly _meta = signal<PaginationMeta | null>(null);
  private readonly _tab = signal<CouponTab>("all");
  private readonly _query = signal<ListQuery>({ pageNumber: 1, pageSize: TABLE_PAGE_SIZE });
  private readonly _loading = signal(false);
  private readonly _hasError = signal(false);
  /** Mutations in flight. A counter so one finishing can't clear `saving` while another still runs. */
  private readonly pendingMutations = signal(0);

  /** Newest request wins; the id stops an obsolete request's `finalize` clearing `loading`. */
  private inFlight?: Subscription;
  private requestId = 0;

  readonly coupons = this._coupons.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly tab = this._tab.asReadonly();
  readonly query = this._query.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly hasError = this._hasError.asReadonly();
  /** A mutation (create / update / toggle / delete) is in flight. */
  readonly saving = computed(() => this.pendingMutations() > 0);
  /** The tab counts. */
  readonly summary = computed(() => readCouponsSummary(this._meta()));

  // ----------------------------------------------------------
  // List commands
  // ----------------------------------------------------------

  /** Open the screen on "All", page 1, no search or branch filter — and load it. */
  initialize(keep = false): void {
    if (!keep) {
      this._tab.set("all");
      this._query.set({ pageNumber: 1, pageSize: TABLE_PAGE_SIZE });
      this._coupons.set([]);
      this._meta.set(null);
    }
    this.load();
  }

  /**
   * Issue a list request for the current tab + query. Only the latest response may write
   * `coupons` / `meta` or clear `loading`. A failure sets `hasError` but keeps the previous rows.
   */
  load(): void {
    const currentRequest = ++this.requestId;

    this.inFlight?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.inFlight = this.repository
      .getCoupons({ ...this._query(), statuses: statusesForTab(this._tab()) })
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
        this._coupons.set(res.data ?? []);
        this._meta.set(res.meta);
      });
  }

  /** Switch the status tab and reload from page 1. Clicking the current tab does nothing. */
  setTab(tab: CouponTab): void {
    if (tab === this._tab()) return;
    this._tab.set(tab);
    this._query.update((q) => ({ ...q, pageNumber: 1 }));
    this.load();
  }

  /** Apply a search (empty clears it) and reload from page 1. */
  setSearch(search: string | undefined): void {
    this._query.update((q) => ({ ...q, search: search?.trim() || undefined, pageNumber: 1 }));
    this.load();
  }

  /** Filter by the branch the coupon is usable in (`undefined` = every branch) and reload from page 1. */
  setBranch(branchId: number | undefined): void {
    this._query.update((q) => ({ ...q, branchId, pageNumber: 1 }));
    this.load();
  }

  /** Jump to a page and reload. The table owns the upper bound. */
  setPage(pageNumber: number): void {
    this._query.update((q) => ({ ...q, pageNumber }));
    this.load();
  }

  // ----------------------------------------------------------
  // Detail
  // ----------------------------------------------------------

  /** One coupon, or `null` when it can't be loaded (error already toasted / `status: false`). */
  getCoupon(id: number): Observable<CouponDetails | null> {
    return this.repository.getCouponById(id).pipe(
      map((res) => (res.status ? res.data : null)),
      catchError(() => of(null)),
    );
  }

  // ----------------------------------------------------------
  // Mutations
  // ----------------------------------------------------------

  /** Create a coupon → its new id, or `null` on failure; reloads the list. */
  createCoupon(payload: CreateCouponPayload): Observable<number | null> {
    return this.mutate(this.repository.createCoupon(payload), () => "COUPONS.CREATED").pipe(
      map((res) => res?.data ?? null),
      tap((id) => id !== null && this.load()),
    );
  }

  /** Update a coupon → `true` on success; reloads the list. */
  updateCoupon(id: number, payload: UpdateCouponPayload): Observable<boolean> {
    return this.mutate(this.repository.updateCoupon(id, payload), () => "COUPONS.UPDATED").pipe(
      map((res) => res !== null),
      tap((ok) => ok && this.load()),
    );
  }

  /**
   * Stop a coupon / resume a stopped one → `true` on success; reloads the list (and the tab
   * counts). The toast says which one happened, decided from the coupon's status at the moment
   * of the call (`current` is the coupon on screen — the list row or the details).
   */
  toggleStatus(coupon: Pick<CouponListItem, "id" | "status">): Observable<boolean> {
    const successKey = isCouponStopped(coupon) ? "COUPONS.RESUMED" : "COUPONS.STOPPED";

    return this.mutate(this.repository.toggleCouponStatus(coupon.id), () => successKey).pipe(
      map((res) => res !== null),
      tap((ok) => ok && this.load()),
    );
  }

  /** Permanently delete coupons (all-or-nothing) → `true` on success; reloads the list. */
  remove(ids: number[]): Observable<boolean> {
    const payload: DeleteCouponsRequest = { ids };

    return this.mutate(this.repository.deleteCoupons(payload), () =>
      ids.length === 1 ? "COUPONS.DELETED" : "COUPONS.DELETED_MANY",
    ).pipe(
      map((res) => res !== null),
      tap((ok) => ok && this.reloadAfterRemoval(ids.length)),
    );
  }

  // ----------------------------------------------------------
  // Internals
  // ----------------------------------------------------------

  /** If the delete emptied the current page, step back one page first. */
  private reloadAfterRemoval(removed: number): void {
    const pageEmptied = this._coupons().length <= removed && this._query().pageNumber > 1;
    if (pageEmptied) this._query.update((q) => ({ ...q, pageNumber: q.pageNumber - 1 }));
    this.load();
  }

  /**
   * Runs a mutation with the `saving` flag, toasts our own i18n success key (the backend message
   * is English-only) and turns every failure into `null`. A `status: false` body counts as a
   * failure too.
   */
  private mutate<T>(
    request: Observable<ApiResponse<T>>,
    successKey: () => string,
  ): Observable<ApiResponse<T> | null> {
    this.pendingMutations.update((n) => n + 1);

    return request.pipe(
      map((res) => {
        if (!res.status) throw new Error(res.message);
        return res;
      }),
      tap(() => this.notify.success(successKey())),
      catchError(() => of(null)),
      finalize(() => this.pendingMutations.update((n) => n - 1)),
    );
  }
}
