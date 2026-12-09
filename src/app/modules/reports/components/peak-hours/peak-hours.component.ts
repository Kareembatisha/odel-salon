import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { PeakHours } from "../../model/report.model";
import { count, heatLevel, hourLabel, weekdayName } from "../../utils/report-format.util";

interface HeatCell {
  /** The count with the language's digits; empty for a cell with no bookings. */
  text: string;
  level: 0 | 1 | 2 | 3 | 4;
  title: string;
}

/**
 * The peak-hours heat map: a row per open day (Saturday first), a column per hour, every cell shaded
 * by its count against the busiest cell. A real table, so a screen reader reads "Thursday, 7 PM:
 * 14 bookings". Under it, the busiest day and the two busiest consecutive hours.
 */
@Component({
  selector: "app-peak-hours",
  standalone: true,
  imports: [TranslateModule],
  templateUrl: "./peak-hours.component.html",
  styleUrl: "./peak-hours.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeakHoursComponent {
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  readonly peakHours = input.required<PeakHours>();

  protected readonly hours = computed(() => {
    const lang = this.language.currentLang();
    return this.peakHours().hours.map((h) => hourLabel(h, lang));
  });

  protected readonly rows = computed(() => {
    const lang = this.language.currentLang();
    const { days, hours, maxCount } = this.peakHours();

    return days.map((day) => ({
      name: weekdayName(day.dayOfWeek, lang),
      cells: day.counts.map<HeatCell>((c, i) => ({
        text: c > 0 ? count(c, lang) : "",
        level: heatLevel(c, maxCount),
        title: this.translate.instant("REPORTS.PEAK.CELL", {
          day: weekdayName(day.dayOfWeek, lang),
          hour: hourLabel(hours[i], lang),
          count: count(c, lang),
        }),
      })),
    }));
  });

  protected readonly hasBookings = computed(() => this.peakHours().maxCount > 0);

  /** "Busiest day: Thursday · Peak hours: 7 PM – 9 PM". */
  protected readonly summary = computed(() => {
    const lang = this.language.currentLang();
    const { busiestDay, peakFromHour, peakToHour } = this.peakHours();
    const t = (key: string, params?: object): string => this.translate.instant(key, params);

    return {
      day:
        busiestDay === null
          ? null
          : t("REPORTS.PEAK.BUSIEST_DAY", { day: weekdayName(busiestDay, lang) }),
      hours:
        peakFromHour === null || peakToHour === null
          ? null
          : t("REPORTS.PEAK.PEAK_HOURS", {
              from: hourLabel(peakFromHour, lang),
              to: hourLabel(peakToHour, lang),
            }),
    };
  });
}
