import { ChangeDetectionStrategy, Component, computed, inject, input, model } from "@angular/core";
import { TranslateModule } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { BranchWorkingHour } from "@modules/branches/model/branch.model";
import { BarberWorkingDay } from "../../model/barber.model";
import { branchRange, formatRange, toMinutes, weekdayName } from "../../utils/barber-schedule.util";

export type DayMode = "branch" | "own" | "off";

/**
 * A barber's seven days: each is the branch hours (default), own hours, or a weekly day off.
 * A day the branch is closed is shown as such and can't be changed.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-week-editor",
  imports: [TranslateModule],
  templateUrl: "./week-editor.html",
  styleUrl: "./week-editor.scss",
})
export class WeekEditor {
  private readonly language = inject(LanguageService);

  readonly days = model.required<BarberWorkingDay[]>();
  /** The branch's hours; null while unknown (no column, nothing is checked). */
  readonly hours = input<BranchWorkingHour[] | null>(null);
  readonly disabled = input(false);

  protected readonly rows = computed(() => {
    const lang = this.language.currentLang();
    const hours = this.hours();
    return this.days().map((day) => {
      const branch = hours ? branchRange(hours, day.dayOfWeek) : null;
      const mode: DayMode = !day.isWorking
        ? "off"
        : day.startTime || day.endTime
          ? "own"
          : "branch";
      return {
        dayOfWeek: day.dayOfWeek,
        name: weekdayName(day.dayOfWeek, lang),
        closed: !!hours && !branch,
        branch: branch ? formatRange(branch, lang) : null,
        mode,
        from: day.startTime?.slice(0, 5) ?? "",
        to: day.endTime?.slice(0, 5) ?? "",
      };
    });
  });

  protected onMode(dayOfWeek: number, event: Event): void {
    const mode = (event.target as HTMLSelectElement).value as DayMode;
    // Own hours start from the branch's, so the barber's start or end is one edit away.
    const branch = this.hours()?.find((h) => h.dayOfWeek === dayOfWeek);
    this.patch(dayOfWeek, {
      isWorking: mode !== "off",
      startTime: mode === "own" ? (branch?.openTime ?? "10:00:00") : null,
      endTime: mode === "own" ? (branch?.closeTime ?? "22:00:00") : null,
    });
  }

  protected onTime(dayOfWeek: number, field: "startTime" | "endTime", event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.patch(dayOfWeek, {
      [field]: value && Number.isFinite(toMinutes(value)) ? `${value}:00` : null,
    });
  }

  private patch(dayOfWeek: number, change: Partial<BarberWorkingDay>): void {
    this.days.update((days) =>
      days.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...change } : d)),
    );
  }
}
