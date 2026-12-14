import { RevenueBar, RevenueGranularity } from "../model/report.model";

import { locale } from "@shared/utils/format.util";

/** The label under a bar: the day of the month, or the month's short name. */
export function barLabel(bar: RevenueBar, granularity: RevenueGranularity, lang: string): string {
  const [y, m, d] = bar.date.split("-").map(Number);
  return granularity === RevenueGranularity.Monthly
    ? new Intl.DateTimeFormat(locale(lang), { timeZone: "UTC", month: "short" }).format(
        new Date(Date.UTC(y, m - 1, d)),
      )
    : new Intl.NumberFormat(locale(lang)).format(d);
}

/** A bar's height in %, relative to the tallest; a bar with revenue is never thinner than 2%. */
export function barHeight(revenue: number, max: number): number {
  if (revenue <= 0 || max <= 0) return 0;
  return Math.max(2, Math.round((revenue / max) * 100));
}

/** 0 (nothing) to 4 (the busiest) — how dark a heat-map cell is. */
export function heatLevel(countValue: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (countValue <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((countValue / max) * 4))) as 1 | 2 | 3 | 4;
}

/** Whether a change is good: more revenue is good, a higher missed rate is bad. */
export function isGoodChange(value: number, higherIsBetter: boolean): boolean {
  return higherIsBetter ? value > 0 : value < 0;
}
