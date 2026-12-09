import { DestroyRef, Injectable, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { BehaviorSubject, Subject, catchError, merge, of, switchMap, timer } from "rxjs";

import { OverviewCounters } from "../model/overview.model";
import { DASHBOARD_REPOSITORY } from "../repository/dashboard.repository";

const REFRESH_MS = 60_000;

/**
 * The sidebar badges (`GET /overview/counters`): today's bookings, payment reviews waiting and
 * low ratings. Its own small request — never the full overview — read once when the sidebar
 * starts it, then every minute. Follows the branch the Overview page picked; before that (or
 * when none is picked) it asks for all branches. A failed read leaves the last numbers in place.
 */
@Injectable({ providedIn: "root" })
export class OverviewCountersService {
  private readonly repository = inject(DASHBOARD_REPOSITORY);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _counters = signal<OverviewCounters | null>(null);
  readonly counters = this._counters.asReadonly();

  private readonly branch$ = new BehaviorSubject<number | undefined>(undefined);
  private readonly refresh$ = new Subject<void>();
  private started = false;

  /** Begin reading (once). */
  start(): void {
    if (this.started) return;
    this.started = true;

    merge(timer(0, REFRESH_MS), this.refresh$)
      .pipe(
        switchMap(() => this.branch$),
        switchMap((branchId) =>
          this.repository.getCounters(branchId).pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (res?.status && res.data) this._counters.set(res.data);
      });
  }

  /** The counters follow this branch (the one the Overview page shows). */
  setBranch(branchId: number | undefined): void {
    this.branch$.next(branchId);
  }

  /** Read again now (after an action changed the numbers). */
  refresh(): void {
    this.refresh$.next();
  }
}
