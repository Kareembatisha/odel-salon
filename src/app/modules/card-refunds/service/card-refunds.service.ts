import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, Subscription, catchError, finalize, map, of, tap } from "rxjs";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import { BranchesService } from "../../branches/service/branches.service";
import { FailedCardRefund, FailedCardRefundsQuery } from "../model/card-refund.model";
import { CardRefundBranchOption } from "../model/card-refund-view.model";
import { CARD_REFUND_REPOSITORY } from "../repository/card-refund.repository";

/** The API's default page size. */
export const CARD_REFUNDS_PAGE_SIZE = 20;

/**
 * State of the "Failed card refunds" list (`/main/bookings/card-refunds`): card refunds that failed
 * and still need a staff member, across every branch by default (unlike the Bookings list, which
 * belongs to one branch) — the branch filter here narrows, it never selects one for you.
 *
 * Every filter / page change reloads. Only the latest response may write the rows, so a slow, stale
 * response can't overwrite fresh results; a failure keeps the previous rows and sets `hasError`.
 *
 * `retry` and `markRefunded` lock only the row being acted on (`pendingIds`), then reload the list
 * quietly either way — after a FAILURE too: a 409 means the row was already out of date.
 */
@Injectable({ providedIn: "root" })
export class CardRefundsService {
  private readonly repository = inject(CARD_REFUND_REPOSITORY);
  private readonly branchesService = inject(BranchesService);
  private readonly notify = inject(NotificationService);

  private readonly _rows = signal<FailedCardRefund[]>([]);
  private readonly _meta = signal<PaginationMeta | null>(null);
  private readonly _query = signal<FailedCardRefundsQuery>(this.freshQuery());
  private readonly _branches = signal<CardRefundBranchOption[]>([]);
  private readonly _loading = signal(false);
  private readonly _branchesLoading = signal(false);
  private readonly _hasError = signal(false);
  private readonly _pendingIds = signal<ReadonlySet<number>>(new Set());

  private inFlight?: Subscription;
  private requestId = 0;

  readonly rows = this._rows.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly query = this._query.asReadonly();
  readonly branches = this._branches.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly branchesLoading = this._branchesLoading.asReadonly();
  readonly hasError = this._hasError.asReadonly();
  readonly pendingIds = this._pendingIds.asReadonly();

  readonly branchId = computed(() => this._query().branchId);
  /** Total still owed, and how many rows — from `meta.additionalData`, null before the first response. */
  readonly counters = computed(() => {
    const meta = this._meta();
    const data = meta?.additionalData as { count?: number; amount?: number } | undefined;
    return data ? { count: data.count ?? 0, amount: data.amount ?? 0 } : null;
  });

  /** Called every time the page opens: page 1, every branch unless a link names one. */
  initialize(branchId?: number): void {
    this._query.set({ ...this.freshQuery(), branchId });
    this._rows.set([]);
    this._meta.set(null);

    // Asked on every visit: BranchesService caches the answer until a branch is added, edited or deleted.
    this._branchesLoading.set(true);
    this.branchesService
      .loadOptions()
      .pipe(finalize(() => this._branchesLoading.set(false)))
      .subscribe((options) => {
        this._branches.set([...options].sort((a, b) => a.id - b.id));
        this.load();
      });
  }

  load(): void {
    const currentRequest = ++this.requestId;

    this.inFlight?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.inFlight = this.repository
      .getFailedCardRefunds(this._query())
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
        this._rows.set(res.data ?? []);
        this._meta.set(res.meta);
      });
  }

  /** `undefined` = every branch. */
  selectBranch(branchId: number | undefined): void {
    if (branchId === this._query().branchId) return;
    this._query.update((q) => ({ ...q, branchId, pageNumber: 1 }));
    this.load();
  }

  setPage(pageNumber: number): void {
    this._query.update((q) => ({ ...q, pageNumber }));
    this.load();
  }

  isPending(paymentId: number): boolean {
    return this._pendingIds().has(paymentId);
  }

  /** "Retry refund": sends it to Paymob again. `true` once it went through. */
  retry(paymentId: number): Observable<boolean> {
    return this.run(
      paymentId,
      this.repository.retryCardRefund(paymentId),
      "CARD_REFUNDS.RETRY_SUCCESS",
    );
  }

  /** "Refunded from Paymob": records a refund made manually from the dashboard. */
  markRefunded(paymentId: number): Observable<boolean> {
    return this.run(
      paymentId,
      this.repository.markCardRefunded(paymentId),
      "CARD_REFUNDS.MARK_SUCCESS",
    );
  }

  /**
   * The shared shape of a row action: locks the row, toasts on success (the backend's message is
   * English-only), turns a failure into `false` (already explained by the mock / interceptor), and
   * reloads the list quietly either way — the row acted on is stale either way.
   */
  private run(
    paymentId: number,
    request: Observable<ApiResponse<null>>,
    successKey: string,
  ): Observable<boolean> {
    this._pendingIds.update((ids) => new Set(ids).add(paymentId));

    return request.pipe(
      map((res) => {
        if (!res.status) throw new Error(res.message);
        return true;
      }),
      tap(() => {
        this.notify.success(successKey);
        // The last row of a later page just left the list: that page no longer exists.
        const query = this._query();
        if (this._rows().length === 1 && query.pageNumber > 1) {
          this._query.set({ ...query, pageNumber: query.pageNumber - 1 });
        }
      }),
      catchError(() => of(false)),
      tap(() => this.load()),
      finalize(() => {
        this._pendingIds.update((ids) => {
          const next = new Set(ids);
          next.delete(paymentId);
          return next;
        });
      }),
    );
  }

  private freshQuery(): FailedCardRefundsQuery {
    return { pageNumber: 1, pageSize: CARD_REFUNDS_PAGE_SIZE };
  }
}
