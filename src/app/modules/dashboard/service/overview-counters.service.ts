import { DestroyRef, Injectable, effect, inject, signal, untracked } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  BehaviorSubject,
  Subject,
  Subscription,
  catchError,
  merge,
  of,
  switchMap,
  timer,
} from "rxjs";

import { AuthService } from "@modules/auth/service/auth.service";
import { OverviewCounters } from "../model/overview.model";
import { DASHBOARD_REPOSITORY } from "../repository/dashboard.repository";

const REFRESH_MS = 60_000;

/** The branch this read last for, kept across a reload — so the very first read after a
 * refresh already asks for the right branch instead of "all branches" (see `setBranch()`). */
const LAST_BRANCH_KEY = "odl.overview.lastBranchId";

/**
 * The sidebar badges (`GET /overview/counters`): today's bookings, payment reviews waiting and
 * low ratings. Its own small request — never the full overview — read once when the sidebar
 * starts it, then every minute. Follows the branch the Overview page picked; before that (or
 * when none is picked) it asks for all branches. A failed read leaves the last numbers in place.
 * Signing out stops it and forgets the numbers and the branch: the next user starts afresh.
 */
@Injectable({ providedIn: "root" })
export class OverviewCountersService {
  private readonly repository = inject(DASHBOARD_REPOSITORY);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);

  private readonly _counters = signal<OverviewCounters | null>(null);
  readonly counters = this._counters.asReadonly();

  private readonly branch$ = new BehaviorSubject<number | undefined>(this.readLastBranch());
  private readonly refresh$ = new Subject<void>();
  private polling?: Subscription;
  private wasSignedIn = false;

  constructor() {
    // Watches the session, not the Log out button: an expired session or a sign-out in another tab
    // ends it too.
    effect(() => {
      const signedIn = this.auth.isAuthenticated();
      if (this.wasSignedIn && !signedIn) untracked(() => this.stop());
      this.wasSignedIn = signedIn;
    });
  }

  /** Begin reading (once per session). */
  start(): void {
    if (this.polling) return;

    this.polling = merge(timer(0, REFRESH_MS), this.refresh$)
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

  /**
   * The counters follow this branch (the one the Overview page shows).
   *
   * A no-op when it's already the branch in use: without this, reopening the Overview page on a
   * branch it was already reading for (the common case — `branch$` is seeded from the last branch
   * used, see `readLastBranch()`) fired a second, redundant request that immediately cancelled the
   * one already in flight from `start()`'s own first read — a harmless but confusing "(canceled)"
   * row in the network tab on every Overview page load.
   */
  setBranch(branchId: number | undefined): void {
    if (this.branch$.value === branchId) return;
    this.branch$.next(branchId);
    this.writeLastBranch(branchId);
  }

  /** Read again now (after an action changed the numbers). */
  refresh(): void {
    this.refresh$.next();
  }

  private stop(): void {
    this.polling?.unsubscribe();
    this.polling = undefined;
    this._counters.set(null);
    this.branch$.next(undefined);
    this.writeLastBranch(undefined);
  }

  private readLastBranch(): number | undefined {
    if (typeof localStorage === "undefined") return undefined;
    const raw = localStorage.getItem(LAST_BRANCH_KEY);
    const id = raw ? Number(raw) : NaN;
    return Number.isFinite(id) ? id : undefined;
  }

  private writeLastBranch(branchId: number | undefined): void {
    if (typeof localStorage === "undefined") return;
    if (branchId === undefined) localStorage.removeItem(LAST_BRANCH_KEY);
    else localStorage.setItem(LAST_BRANCH_KEY, String(branchId));
  }
}
