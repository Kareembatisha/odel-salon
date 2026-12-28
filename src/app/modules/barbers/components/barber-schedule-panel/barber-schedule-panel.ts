import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { addDays, formatSalonDate } from "@shared/utils/salon-date.util";
import { AuthService } from "../../../auth/service/auth.service";
import { BranchesService } from "../../../branches/service/branches.service";
import { BranchWorkingHour } from "../../../branches/model/branch.model";
import {
  BARBER_LEAVE_REASON_MAX_LENGTH,
  BarberDetails,
  BarberTimeOff,
  BarberWorkingDay,
  CreateBarberTimeOffRequest,
} from "../../model/barber.model";
import { BarberScheduleService } from "../../service/barber-schedule.service";
import {
  formatRange,
  salonWorkingDay,
  toRange,
  weekError,
  weekdayName,
} from "../../utils/barber-schedule.util";
import { WeekEditor } from "../week-editor/week-editor";

export type LeaveWhen = "today" | "tomorrow" | "days" | "hours";

/** The server's reason for a refusal; `bookings` = it was a 409 (bookings in the way). */
interface Refusal {
  message: string;
  bookings: boolean;
}

/**
 * One barber's working week and leave, inside a side panel. Needs `Barber.Schedule`.
 *
 * A change that would leave bookings without their barber is refused by the server (409): its
 * reason is shown beside the form with a link to that barber's bookings.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-barber-schedule-panel",
  imports: [
    ConfirmModalComponent,
    RouterLink,
    TranslateModule,
    AppButtonComponent,
    FailedStateComponent,
    SkeletonComponent,
    WeekEditor,
  ],
  templateUrl: "./barber-schedule-panel.html",
  styleUrl: "./barber-schedule-panel.scss",
})
export class BarberSchedulePanel implements OnInit {
  private readonly schedule = inject(BarberScheduleService);
  private readonly branches = inject(BranchesService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);

  readonly barberId = input.required<number>();
  /** Something was saved: today's sheet may have changed. */
  readonly changed = output<void>();

  protected readonly reasonMax = BARBER_LEAVE_REASON_MAX_LENGTH;
  protected readonly whenOptions: readonly LeaveWhen[] = ["today", "tomorrow", "days", "hours"];

  protected readonly barber = signal<BarberDetails | null>(null);
  protected readonly hours = signal<BranchWorkingHour[] | null>(null);
  protected readonly days = signal<BarberWorkingDay[]>([]);
  protected readonly leaves = signal<BarberTimeOff[]>([]);
  protected readonly state = signal<"loading" | "ready" | "failed">("loading");
  protected readonly saving = signal(false);

  protected readonly weekRefusal = signal<Refusal | null>(null);
  protected readonly leaveRefusal = signal<Refusal | null>(null);
  /** The list could not be read — never to be shown as "no leave". */
  protected readonly leavesFailed = signal(false);
  /** Leave waiting for "yes, delete". */
  protected readonly pendingLeave = signal<{ id: number; when: string } | null>(null);

  // ── Add-leave form ───────────────────────────────────
  protected readonly adding = signal(false);
  protected readonly when = signal<LeaveWhen | null>(null);
  protected readonly fromDate = signal("");
  protected readonly toDate = signal("");
  protected readonly fromTime = signal("");
  protected readonly toTime = signal("");
  protected readonly reason = signal("");

  protected readonly canViewBookings = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Booking.View),
  );
  protected readonly today = computed(() => salonWorkingDay(this.hours() ?? []));

  protected readonly weekChanged = computed(
    () => JSON.stringify(this.days()) !== JSON.stringify(this.barber()?.workingHours ?? []),
  );

  protected readonly leaveRows = computed(() => {
    const lang = this.language.currentLang();
    const today = this.today();
    return this.leaves().map((leave) => ({
      id: leave.id,
      when: this.leaveLabel(leave, today, lang),
      reason: leave.reason,
    }));
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.state.set("loading");
    this.schedule.getBarber(this.barberId()).subscribe((barber) => {
      if (!barber) {
        this.state.set("failed");
        return;
      }
      this.barber.set(barber);
      this.days.set(barber.workingHours);
      this.state.set("ready");
      // Without the branch hours the week still works; the server checks them on save.
      this.branches
        .getBranch(barber.branchId)
        .subscribe((branch) => this.hours.set(branch?.workingHours ?? null));
    });
    this.loadLeaves();
  }

  protected loadLeaves(): void {
    this.leavesFailed.set(false);
    this.schedule.getTimeOff(this.barberId()).subscribe((leaves) => {
      if (leaves) this.leaves.set(leaves);
      else this.leavesFailed.set(true);
    });
  }

  /** Edited week, or a leave being written, that closing would throw away. */
  isDirty(): boolean {
    return (
      this.weekChanged() ||
      (this.adding() && !!(this.reason().trim() || this.fromTime() || this.toTime()))
    );
  }

  // ── Week ─────────────────────────────────────────────
  protected onDays(days: BarberWorkingDay[]): void {
    this.days.set(days);
    this.weekRefusal.set(null);
  }

  protected saveWeek(): void {
    if (this.saving()) return;
    const problem = weekError(this.days(), this.hours());
    if (problem) {
      this.weekRefusal.set({
        message: this.translate.instant(`BARBERS.ERRORS.${problem.key}_ON`, {
          day: weekdayName(problem.dayOfWeek, this.language.currentLang()),
        }),
        bookings: false,
      });
      return;
    }

    const days = this.days();
    this.run(this.schedule.setWorkingHours(this.barberId(), days), this.weekRefusal, () => {
      this.barber.update((b) => b && { ...b, workingHours: days });
    });
  }

  // ── Leave ────────────────────────────────────────────
  protected startLeave(): void {
    this.adding.set(true);
    this.when.set(null);
    this.fromDate.set(this.today());
    this.toDate.set(this.today());
    this.fromTime.set("");
    this.toTime.set("");
    this.reason.set("");
    this.leaveRefusal.set(null);
  }

  protected pick(when: LeaveWhen): void {
    this.when.set(when);
    this.leaveRefusal.set(null);
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected saveLeave(): void {
    if (this.saving()) return;
    const payload = this.leavePayload();
    if (typeof payload === "string") {
      this.leaveRefusal.set({ message: this.translate.instant(payload), bookings: false });
      return;
    }

    this.run(this.schedule.createTimeOff(this.barberId(), payload), this.leaveRefusal, () => {
      this.adding.set(false);
      this.loadLeaves();
    });
  }

  protected removeLeave(id: number): void {
    if (this.saving()) return;
    this.pendingLeave.set(null);
    this.run(this.schedule.deleteTimeOff(id), this.leaveRefusal, () => {
      this.leaves.update((list) => list.filter((l) => l.id !== id));
    });
  }

  /** The request body, or the i18n key of what is missing. */
  private leavePayload(): CreateBarberTimeOffRequest | string {
    const when = this.when();
    const today = this.today();
    if (!when) return "BARBERS.SCHEDULE.PICK_WHEN";

    const fromDate =
      when === "today" ? today : when === "tomorrow" ? addDays(today, 1) : this.fromDate();
    const toDate = when === "days" ? this.toDate() || fromDate : fromDate;
    if (!fromDate || toDate < fromDate) return "BARBERS.ERRORS.LEAVE_DATES";
    // `min` on the date box does not stop a typed date.
    if (fromDate < today) return "BARBERS.ERRORS.LEAVE_PAST";

    let startTime: string | null = null;
    let endTime: string | null = null;
    if (when === "hours") {
      if (!this.fromTime() || !this.toTime() || this.fromTime() === this.toTime()) {
        return "BARBERS.ERRORS.TIMES_INVALID";
      }
      startTime = `${this.fromTime()}:00`;
      endTime = `${this.toTime()}:00`;
    }

    return { fromDate, toDate, startTime, endTime, reason: this.reason().trim() || null };
  }

  private run(
    request: ReturnType<BarberScheduleService["deleteTimeOff"]>,
    refusal: typeof this.weekRefusal,
    done: () => void,
  ): void {
    this.saving.set(true);
    refusal.set(null);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        done();
        this.changed.emit();
      },
      error: (err: { status?: number; message?: string; error?: { message?: string } }) => {
        this.saving.set(false);
        refusal.set({
          message: err.error?.message ?? err.message ?? "",
          bookings: err.status === 409,
        });
      },
    });
  }

  private leaveLabel(leave: BarberTimeOff, today: string, lang: string): string {
    const day = (date: string): string =>
      date === today
        ? this.translate.instant("BARBERS.SCHEDULE.TODAY_SHORT")
        : date === addDays(today, 1)
          ? this.translate.instant("BARBERS.SCHEDULE.TOMORROW")
          : formatSalonDate(date, lang);

    if (leave.startTime && leave.endTime) {
      const range = formatRange(toRange(leave.startTime, leave.endTime), lang);
      return `${day(leave.fromDate)} · ${range}`;
    }
    return leave.fromDate === leave.toDate
      ? day(leave.fromDate)
      : `${day(leave.fromDate)} – ${day(leave.toDate)}`;
  }
}
