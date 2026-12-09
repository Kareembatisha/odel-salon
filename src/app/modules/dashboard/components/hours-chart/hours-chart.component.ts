import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { count, hourLabel } from "../../../reports/utils/report-format.util";
import { OverviewHourItem, OverviewHourState } from "../../model/overview.model";

interface Bar {
  hour: string;
  value: string;
  /** Column height, % of the busiest hour. */
  height: number;
  state: "past" | "current" | "upcoming";
  title: string;
}

/**
 * Today's bookings by hour: one column per hour the API sent — nothing is filled in. Past hours
 * are muted, the current one is the accent, upcoming ones are outlined. Plain CSS columns (no
 * chart library in the project), each with a text label and a tooltip for screen readers.
 */
@Component({
  selector: "app-hours-chart",
  standalone: true,
  imports: [TranslateModule],
  templateUrl: "./hours-chart.component.html",
  styleUrl: "./hours-chart.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HoursChartComponent {
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  readonly items = input.required<OverviewHourItem[]>();

  protected readonly bars = computed<Bar[]>(() => {
    const lang = this.language.currentLang();
    const items = this.items();
    const max = Math.max(...items.map((i) => i.count), 0);

    return items.map((i) => ({
      hour: hourLabel(i.hour, lang),
      value: count(i.count, lang),
      height: max > 0 ? (i.count / max) * 100 : 0,
      state:
        i.state === OverviewHourState.Past
          ? "past"
          : i.state === OverviewHourState.Current
            ? "current"
            : "upcoming",
      title: this.translate.instant("OVERVIEW.HOURS.BAR_TITLE", {
        hour: hourLabel(i.hour, lang),
        count: count(i.count, lang),
      }),
    }));
  });
}
