import { computed, inject, Injectable, signal } from "@angular/core";
import { Observable, Subscription, catchError, finalize, map, of, shareReplay, tap } from "rxjs";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import { CARD_PAGE_SIZE } from "@shared/model/pagination.constants";
import {
  BranchDetails,
  BranchListItem,
  BranchPayload,
  BranchesQuery,
  DeleteBranchesRequest,
} from "../model/branch.model";
import { BRANCH_REPOSITORY } from "../repository/branch.repository";

// ============================================================
// Constants
// ============================================================

// ============================================================
// Service
// ============================================================

/**
 * BranchesService — list state (server-side search, visibility filter, paging)
 * and branch mutations.
 *
 * Owns the query/result/loading signals that back the branch list screen,
 * and re-issues the list request whenever the query changes.
 *
 * Mutations resolve to a plain result (`id`/`true` on success, `null`/`false`
 * on failure). The service toasts a localized success message; failures were
 * already explained by the error interceptor, so callers only decide what to
 * do next (navigate, close a dialog…).
 */
@Injectable({ providedIn: "root" })
export class BranchesService {
  // ----------------------------------------------------------
  // Injected Dependencies
  // ----------------------------------------------------------

  private readonly repository = inject(BRANCH_REPOSITORY);
  private readonly notify = inject(NotificationService);

  // ----------------------------------------------------------
  // Private State
  // ----------------------------------------------------------

  private readonly _branches = signal<BranchListItem[]>([]);
  private readonly _meta = signal<PaginationMeta | null>(null);
  private readonly _query = signal<BranchesQuery>({
    pageNumber: 1,
    pageSize: CARD_PAGE_SIZE,
  });
  private readonly _loading = signal(false);
  private readonly _hasError = signal(false);
  /** Mutations in flight. A counter (not a boolean) so one finishing can't clear `saving` while another is still running. */
  private readonly pendingMutations = signal(0);

  /**
   * In-flight list request — a newer one cancels it so a slow, stale
   * response can't overwrite fresh results.
   *
   * Paired with {@link requestId}: the unsubscribe alone stops the late
   * subscription, but `finalize` can still fire for a request that is
   * torn down mid-flight, so the id check is what actually prevents an
   * obsolete request from clearing the current request's `loading` flag.
   */
  private inFlight?: Subscription;
  private requestId = 0;

  /** Cached {@link loadOptions} result — cleared by any mutation that could change it. */
  private optionsCache$: Observable<Array<Pick<BranchListItem, "id" | "nameAr" | "nameEn" | "isVisible">>> | null =
    null;

  // ----------------------------------------------------------
  // Public Read-Only State
  // ----------------------------------------------------------

  readonly branches = this._branches.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly query = this._query.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly hasError = this._hasError.asReadonly();
  /** A mutation (create / update / toggle / delete) is in flight. */
  readonly saving = computed(() => this.pendingMutations() > 0);

  // ----------------------------------------------------------
  // List Commands
  // ----------------------------------------------------------

  /**
   * Issue a list request for the current {@link _query}.
   *
   * Safe to call concurrently: a newer call unsubscribes the previous
   * request and bumps {@link requestId}, so only the latest response is
   * permitted to write `branches` / `meta` or clear `loading`.
   *
   * Errors are swallowed into `hasError` — the previous `branches` and
   * `meta` are intentionally left in place so a transient failure does
   * not blank the screen.
   */
  load(): void {
    const currentRequest = ++this.requestId;

    this.inFlight?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.inFlight = this.repository
      .getBranches(this._query())
      .pipe(
        catchError(() => {
          this._hasError.set(true);
          return of(null);
        }),
        finalize(() => {
          if (currentRequest === this.requestId) {
            this._loading.set(false);
          }
        }),
      )
      .subscribe((res) => {
        if (!res) return;
        this._branches.set(res.data ?? []);
        this._meta.set(res.meta);
      });
  }

  /**
   * Apply filter changes and reload from page 1.
   *
   * Any filter change goes back to page 1 — otherwise a filter that
   * shrinks the result set could strand the user on a page that no
   * longer exists.
   */
  setFilters(filters: Partial<Pick<BranchesQuery, "search" | "isVisible">>): void {
    this._query.update((q) => ({ ...q, ...filters, pageNumber: 1 }));
    this.load();
  }

  /**
   * Jump to a specific page and reload.
   *
   * Does not clamp `pageNumber` against `meta.totalPages` — the caller
   * (typically a pager component) owns that bound. An out-of-range page
   * is a valid request; it simply comes back with empty `data`.
   */
  setPage(pageNumber: number): void {
    this._query.update((q) => ({ ...q, pageNumber }));
    this.load();
  }

  /**
   * Branches for dropdowns (e.g. the chairs filter and form). Independent of the list
   * screen's search / paging / loading state — it never touches those signals.
   * Capped at the API maximum page size (100); a failure yields an empty list.
   *
   * Shared and cached: nearly every module (services, offers, customers, barbers, bookings,
   * card refunds, packages…) calls this once per page load for its branch
   * filter — before this cache, opening any of those pages re-fetched the full branches list
   * from scratch every time, even though it had just been read seconds earlier for another
   * page. `createBranch` / `updateBranch` / `remove` clear it since they can change what this
   * returns; so does `toggleStatus`, as the options say which branches are visible.
   */
  loadOptions(): Observable<
    Array<Pick<BranchListItem, "id" | "nameAr" | "nameEn" | "isVisible">>
  > {
    if (!this.optionsCache$) {
      this.optionsCache$ = this.repository.getBranches({ pageNumber: 1, pageSize: 100 }).pipe(
        map((res) =>
          // Oldest first: every dropdown reads the same way (the list itself is newest first).
          (res.data ?? [])
            .map(({ id, nameAr, nameEn, isVisible }) => ({ id, nameAr, nameEn, isVisible }))
            .sort((a, b) => a.id - b.id),
        ),
        catchError(() => {
          // Don't cache a failure — an empty list would otherwise stick around (via
          // shareReplay) until a full page reload; the next caller gets a fresh try instead.
          this.optionsCache$ = null;
          return of([]);
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.optionsCache$;
  }

  // ----------------------------------------------------------
  // Detail
  // ----------------------------------------------------------

  /**
   * Fetch a single branch with its working hours.
   *
   * Resolves to `null` when the branch can't be loaded (HTTP error already
   * toasted by the interceptor, or a `status: false` body such as the mock's
   * 404) so pages can show a failed state instead of handling errors.
   */
  getBranch(id: number): Observable<BranchDetails | null> {
    return this.repository.getBranchById(id).pipe(
      map((res) => (res.status ? res.data : null)),
      catchError(() => of(null)),
    );
  }

  // ----------------------------------------------------------
  // Mutations
  // ----------------------------------------------------------

  /**
   * Create a branch → its new id, or `null` on failure.
   *
   * Does not reload the list: the list page resets and reloads itself on
   * entry, and the caller navigates away after a successful save.
   */
  createBranch(payload: BranchPayload): Observable<number | null> {
    return this.mutate(this.repository.createBranch(payload), "BRANCHES.CREATED").pipe(
      tap((res) => res && (this.optionsCache$ = null)),
      map((res) => res?.data ?? null),
    );
  }

  /** Update a branch → `true` on success. Same list-refresh contract as {@link createBranch}. */
  updateBranch(id: number, payload: BranchPayload): Observable<boolean> {
    return this.mutate(this.repository.updateBranch(id, payload), "BRANCHES.UPDATED").pipe(
      tap((res) => res && (this.optionsCache$ = null)),
      map((res) => res !== null),
    );
  }

  /** Show / hide a branch in the app → `true` on success; reloads the list. */
  toggleStatus(id: number): Observable<boolean> {
    return this.mutate(this.repository.toggleBranchStatus(id), "BRANCHES.STATUS_UPDATED").pipe(
      map((res) => res !== null),
      tap((ok) => {
        if (!ok) return;
        this.optionsCache$ = null; // the options carry `isVisible`
        this.load();
      }),
    );
  }

  /** Permanently delete branches (all-or-nothing) → `true` on success; reloads the list. */
  remove(ids: number[]): Observable<boolean> {
    const payload: DeleteBranchesRequest = { ids };

    return this.mutate(this.repository.deleteBranches(payload), ids.length === 1 ? "BRANCHES.DELETED" : "BRANCHES.DELETED_MANY").pipe(
      map((res) => res !== null),
      tap((ok) => {
        if (!ok) return;
        this.optionsCache$ = null;
        this.reloadAfterRemoval(ids.length);
      }),
    );
  }

  /**
   * Reload after a delete. If it emptied the current page, step back one page
   * first — otherwise the user lands on a page that no longer exists.
   */
  private reloadAfterRemoval(removed: number): void {
    const pageEmptied = this._branches().length <= removed && this._query().pageNumber > 1;

    if (pageEmptied) {
      this._query.update((q) => ({ ...q, pageNumber: q.pageNumber - 1 }));
    }

    this.load();
  }

  /**
   * Runs a mutation with the `saving` flag, toasts our own i18n success key
   * (the backend message is English-only), and turns every failure into `null`.
   * A `status: false` body counts as a failure too (the mock answers 404 that way).
   */
  private mutate<T>(
    request: Observable<ApiResponse<T>>,
    successKey: string,
  ): Observable<ApiResponse<T> | null> {
    this.pendingMutations.update((n) => n + 1);

    return request.pipe(
      map((res) => {
        if (!res.status) throw new Error(res.message);
        return res;
      }),
      tap(() => this.notify.success(successKey)),
      catchError(() => of(null)),
      finalize(() => this.pendingMutations.update((n) => n - 1)),
    );
  }
}
