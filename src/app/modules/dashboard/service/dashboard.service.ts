import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, catchError, finalize, map, of, tap } from "rxjs";

import { BookingDetailsService } from "../../bookings/service/booking-details.service";
import { OverviewData } from "../model/overview.model";
import { DASHBOARD_REPOSITORY } from "../repository/dashboard.repository";
import { OverviewCountersService } from "./overview-counters.service";

/**
 * `cardRefundIssues` is newer than the rest of `needsAction`; an older backend response may not
 * send it yet. Default it so the Overview page never crashes on a stale API deploy.
 */
function withCardRefundIssuesFallback(data: OverviewData): OverviewData {
  return data.needsAction?.cardRefundIssues
    ? data
    : { ...data, needsAction: { ...data.needsAction, cardRefundIssues: { count: 0, amount: 0 } } };
}

/**
 * DashboardService — state of the Overview page (signals): the picked branch's overview, a
 * `loading` / `hasError` pair, and the two session actions.
 *
 * A background refresh (the page asks for one every minute) keeps what is on screen while it runs
 * and when it fails, so a hiccup never blanks the dashboard. Answers of a branch that is no longer
 * the picked one are dropped.
 */
@Injectable({ providedIn: "root" })
export class DashboardService {
  private readonly repository = inject(DASHBOARD_REPOSITORY);
  private readonly bookings = inject(BookingDetailsService);
  private readonly counters = inject(OverviewCountersService);

  private readonly _overview = signal<OverviewData | null>(null);
  private readonly _branchId = signal<number | null>(null);
  private readonly _loading = signal(false);
  private readonly _hasError = signal(false);
  private readonly _busyIds = signal<number[]>([]);

  readonly overview = this._overview.asReadonly();
  readonly branchId = this._branchId.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly hasError = this._hasError.asReadonly();
  /** Bookings with a Start / End request in flight. */
  readonly busyIds = this._busyIds.asReadonly();
  readonly actionPending = computed(() => this._busyIds().length > 0);

  /** Pick a branch and read its overview (nothing of the previous branch stays on screen). */
  selectBranch(branchId: number): void {
    if (branchId !== this._branchId()) {
      this._branchId.set(branchId);
      this._overview.set(null);
      this.counters.setBranch(branchId);
    }
    this.load();
  }

  /** Read the picked branch again, without clearing the screen. */
  reload(): void {
    this.load();
  }

  private load(): void {
    const branchId = this._branchId();
    if (branchId === null) return;

    this._loading.set(true);
    this.repository
      .getOverview(branchId)
      .pipe(
        map((res) => (res.status && res.data ? withCardRefundIssuesFallback(res.data) : null)),
        catchError(() => of(null)),
        finalize(() => {
          if (branchId === this._branchId()) this._loading.set(false);
        }),
      )
      .subscribe((data) => {
        if (branchId !== this._branchId()) return;
        this._hasError.set(data === null);
        if (data) this._overview.set(data);
      });
  }

  /** "Start session": the customer is in the chair. Reads the overview again once it went through. */
  startSession(bookingId: number): Observable<boolean> {
    return this.act(bookingId, this.bookings.start(bookingId));
  }

  /** "End session". */
  endSession(bookingId: number): Observable<boolean> {
    return this.act(bookingId, this.bookings.complete(bookingId));
  }

  private act(bookingId: number, request: Observable<boolean>): Observable<boolean> {
    this._busyIds.update((ids) => [...ids, bookingId]);
    return request.pipe(
      // Went through or refused (409: the page was out of date) — either way, show the real state.
      tap(() => {
        this.load();
        this.counters.refresh();
      }),
      finalize(() => this._busyIds.update((ids) => ids.filter((id) => id !== bookingId))),
    );
  }
}
