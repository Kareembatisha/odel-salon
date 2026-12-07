import { addDays, cairoToday, isValidDate } from "../../offers/utils/offer-dates.util";
import { REPORT_MAX_CUSTOM_DAYS, ReportPeriod, ReportPeriodRange } from "../model/report.model";

/** Whole days between two `yyyy-MM-dd` dates (`to` − `from`). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** What is wrong with a custom range, or `ok`. */
export type RangeProblem = "ok" | "required" | "invalid" | "order" | "tooLong";

/**
 * The contract's rules for a Custom period: both dates, real dates, `to` on or after `from`, at
 * most 366 days (inclusive). Whitespace-only counts as empty.
 */
export function validateCustomRange(from: string, to: string): RangeProblem {
  const f = from.trim();
  const t = to.trim();
  if (!f || !t) return "required";
  if (!isValidDate(f) || !isValidDate(t)) return "invalid";
  if (t < f) return "order";
  return daysBetween(f, t) + 1 > REPORT_MAX_CUSTOM_DAYS ? "tooLong" : "ok";
}

/**
 * The dates a period covers and the period it is compared with, like the backend works them out:
 * Today = today; Last 7 / 30 days = that many days ending today; This year = Jan 1 to today;
 * Custom = the given dates. "Previous" is the same number of days right before — for This year, the
 * same part of last year.
 */
export function resolvePeriod(
  period: ReportPeriod,
  from: string | undefined,
  to: string | undefined,
  today: string = cairoToday(),
): ReportPeriodRange {
  const days = (n: number): ReportPeriodRange => ({
    from: addDays(today, -(n - 1)),
    to: today,
    previousFrom: addDays(today, -(2 * n - 1)),
    previousTo: addDays(today, -n),
  });

  switch (period) {
    case ReportPeriod.Today:
      return days(1);
    case ReportPeriod.Last7Days:
      return days(7);
    case ReportPeriod.Last30Days:
      return days(30);
    case ReportPeriod.ThisYear: {
      const year = Number(today.slice(0, 4));
      return {
        from: `${year}-01-01`,
        to: today,
        previousFrom: `${year - 1}-01-01`,
        // the same part of last year (Feb 29 → Feb 28)
        previousTo: isValidDate(`${year - 1}-${today.slice(5)}`)
          ? `${year - 1}-${today.slice(5)}`
          : `${year - 1}-02-28`,
      };
    }
    default: {
      const f = from ?? today;
      const t = to ?? today;
      const length = daysBetween(f, t) + 1;
      return { from: f, to: t, previousFrom: addDays(f, -length), previousTo: addDays(f, -1) };
    }
  }
}

/** Every `yyyy-MM-dd` from `from` to `to`, inclusive. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** 0 = Sunday … 6 = Saturday, for a `yyyy-MM-dd` date. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
