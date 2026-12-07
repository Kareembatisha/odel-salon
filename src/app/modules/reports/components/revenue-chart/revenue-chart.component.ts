import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { RevenueReport } from "../../model/report.model";
import { barHeight, barLabel, dateLabel, money, weekdayName } from "../../utils/report-format.util";

/** One bar, ready to draw. */
export interface ChartBar {
  height: number;
  label: string;
  /** Written on hover and read by screen readers: "Oct 15 — EGP 11,550". */
  title: string;
  closed: boolean;
  best: boolean;
  showLabel: boolean;
}

/** About this many labels fit under the bars; the others are skipped. */
const MAX_LABELS = 12;

/**
 * The revenue chart: one bar per day (or per month for long periods), the tallest marked as the
 * best, closed days drawn short and grey. Plain HTML / CSS — no chart library — so it works in
 * both directions and in dark mode. Below it, three notes: the best day, the two busiest weekdays,
 * and the weekdays every selected branch is closed.
 */
@Component({
  selector: "app-revenue-chart",
  standalone: true,
  imports: [TranslateModule],
  templateUrl: "./revenue-chart.component.html",
  styleUrl: "./revenue-chart.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RevenueChartComponent {
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  readonly revenue = input.required<RevenueReport>();

  protected readonly bars = computed<ChartBar[]>(() => {
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    const { bars, best, granularity } = this.revenue();
    const max = Math.max(0, ...bars.map((b) => b.revenue));
    const step = Math.max(1, Math.ceil(bars.length / MAX_LABELS));

    return bars.map((bar, i) => ({
      height: bar.isClosed ? 0 : barHeight(bar.revenue, max),
      label: barLabel(bar, granularity, lang),
      title: bar.isClosed
        ? `${dateLabel(bar.date, lang)} — ${this.translate.instant("REPORTS.REVENUE.CLOSED")}`
        : `${dateLabel(bar.date, lang)} — ${money(bar.revenue, lang, currency)}`,
      closed: bar.isClosed,
      best: best !== null && bar.date === best.date,
      showLabel: i % step === 0,
    }));
  });

  protected readonly hasRevenue = computed(() => this.revenue().best !== null);

  /** The notes under the chart, already translated. */
  protected readonly notes = computed(() => {
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const { best, busiestDays, closedDays } = this.revenue();
    const days = (list: number[]): string => list.map((d) => weekdayName(d, lang)).join(" · ");

    return {
      best: best
        ? t("REPORTS.REVENUE.BEST", {
            date: dateLabel(best.date, lang),
            amount: money(best.revenue, lang, currency),
          })
        : null,
      busiest: busiestDays.length
        ? t("REPORTS.REVENUE.BUSIEST", { days: days(busiestDays) })
        : null,
      closed: closedDays.length
        ? t("REPORTS.REVENUE.CLOSED_DAYS", { days: days(closedDays) })
        : null,
    };
  });
}
