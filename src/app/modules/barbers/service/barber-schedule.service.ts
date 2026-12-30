import { Injectable, inject, signal } from "@angular/core";
import { defaultBranch, readLastBranch, writeLastBranch } from "@shared/utils/branch-choice.util";
import { Observable, Subscription, catchError, finalize, map, of, tap } from "rxjs";

import { NotificationService } from "@core/services/notification.service";

import { BranchesService } from "../../branches/service/branches.service";
import {
  BarberDetails,
  BarberScheduleRow,
  BarberTimeOff,
  BarberWorkingDay,
  CreateBarberTimeOffRequest,
} from "../model/barber.model";
import { BARBER_REPOSITORY } from "../repository/barber.repository";
import { ScheduleBranchOption } from "../model/barber-view.model";

/**
 * Barbers' working time: today's sheet of ONE branch (`/main/barbers/schedule`), and one barber's
 * week and leave (the side panel).
 *
 * The mutations resolve to `true` on success. On failure they throw, because the panel shows the
 * server's reason beside the form (the interceptor has also toasted it).
 */
@Injectable({ providedIn: "root" })
export class BarberScheduleService {
  private readonly repository = inject(BARBER_REPOSITORY);
  private readonly branchesService = inject(BranchesService);
  private readonly notify = inject(NotificationService);

  private readonly _rows = signal<BarberScheduleRow[]>([]);
  private readonly _branches = signal<ScheduleBranchOption[]>([]);
  private readonly _branchId = signal<number | null>(null);
  private readonly _loading = signal(false);
  private readonly _branchesLoading = signal(false);
  private readonly _hasError = signal(false);

  /** In-flight sheet request — a newer one cancels it so a slow, stale response can't win. */
  private inFlight?: Subscription;
  private requestId = 0;

  readonly rows = this._rows.asReadonly();
  readonly branches = this._branches.asReadonly();
  readonly branchId = this._branchId.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly branchesLoading = this._branchesLoading.asReadonly();
  readonly hasError = this._hasError.asReadonly();

  // ── Today ────────────────────────────────────────────

  /** Loads the branches, keeps the selected one (or takes the oldest), then its sheet. */
  initialize(branchId?: number): void {
    this.presetBranchId = branchId;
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

  /** A failure keeps the rows on screen and sets `hasError`. */
  load(): void {
    const branchId = this._branchId();
    if (branchId === null) return;

    const currentRequest = ++this.requestId;
    this.inFlight?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.inFlight = this.repository
      .getScheduleToday(branchId)
      .pipe(
        map((res) => {
          if (!res.status) throw new Error(res.message);
          return res.data ?? [];
        }),
        catchError(() => {
          this._hasError.set(true);
          return of(null);
        }),
        finalize(() => {
          if (currentRequest === this.requestId) this._loading.set(false);
        }),
      )
      .subscribe((rows) => rows && this._rows.set(rows));
  }

  selectBranch(branchId: number): void {
    if (branchId === this._branchId()) return;
    this._branchId.set(branchId);
    writeLastBranch(branchId);
    this._rows.set([]);
    this.load();
  }

  // ── One barber ───────────────────────────────────────

  getBarber(id: number): Observable<BarberDetails | null> {
    return this.repository.getBarberById(id).pipe(
      map((res) => (res.status ? res.data : null)),
      catchError(() => of(null)),
    );
  }

  /** `null` when it can't be loaded. */
  getTimeOff(id: number): Observable<BarberTimeOff[] | null> {
    return this.repository.getTimeOff(id).pipe(
      map((res) => (res.status ? (res.data ?? []) : null)),
      catchError(() => of(null)),
    );
  }

  setWorkingHours(id: number, days: BarberWorkingDay[]): Observable<boolean> {
    return this.done(this.repository.setWorkingHours(id, days), "BARBERS.SCHEDULE.WEEK_SAVED");
  }

  createTimeOff(id: number, payload: CreateBarberTimeOffRequest): Observable<boolean> {
    return this.done(this.repository.createTimeOff(id, payload), "BARBERS.SCHEDULE.LEAVE_SAVED");
  }

  deleteTimeOff(leaveId: number): Observable<boolean> {
    return this.done(this.repository.deleteTimeOff([leaveId]), "BARBERS.SCHEDULE.LEAVE_DELETED");
  }

  private done(
    request: Observable<{ status: boolean; message: string }>,
    successKey: string,
  ): Observable<boolean> {
    return request.pipe(
      map((res) => {
        if (!res.status) throw new Error(res.message);
        return true;
      }),
      tap(() => this.notify.success(successKey)),
    );
  }

  // ── Private ──────────────────────────────────────────

  /** Keep the selected branch if it still exists, otherwise take the first; then load the sheet. */
  /** The branch a link asked for; consumed by the next {@link ensureBranchAndLoad}. */
  private presetBranchId: number | undefined;

  private ensureBranchAndLoad(): void {
    const options = this._branches();

    // A link can ask for a branch (the Overview does): take it once, if it exists.
    const wanted = this.presetBranchId;
    this.presetBranchId = undefined;
    if (
      wanted !== undefined &&
      wanted !== this._branchId() &&
      options.some((b) => b.id === wanted)
    ) {
      this._branchId.set(wanted);
      this._rows.set([]);
    }

    // Without a link, the branch picked last on any one-branch page wins.
    const stored = wanted === undefined ? readLastBranch() : null;
    if (stored !== null && stored !== this._branchId() && options.some((b) => b.id === stored)) {
      this._branchId.set(stored);
      this._rows.set([]);
    }

    const current = this._branchId();

    if (current === null || !options.some((b) => b.id === current)) {
      this._branchId.set(defaultBranch(options)?.id ?? null);
      this._rows.set([]);
    }

    if (this._branchId() === null) {
      this._loading.set(false);
      return;
    }

    this.load();
  }
}
