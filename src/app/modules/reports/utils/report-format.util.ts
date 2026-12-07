import { formatPrice } from "../../services/utils/service-price.util";
import { RevenueBar, RevenueGranularity } from "../model/report.model";

const locale = (lang: string): string => (lang === "ar" ? "ar-EG" : "en-US");

/** "EGP 52,300" (no cents when there are none). */
export function money(value: number, lang: string, currency: string): string {
  return formatPrice(value, lang, currency);
}

/** A whole number with the language's digits and separators. */
export function count(value: number, lang: string): string {
  return new Intl.NumberFormat(locale(lang)).format(value);
}

/** "4.8%" — one decimal, as the API sends it. */
export function percent(value: number, lang: string): string {
  return `${new Intl.NumberFormat(locale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)}%`;
}

/** "+9.0%" / "−0.4%" — the sign is always written, the minus is a real minus. */
export function signedPercent(value: number, lang: string): string {
  const abs = new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${abs}%`;
}

/** "4.8" — one decimal. */
export function rating(value: number, lang: string): string {
  return new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

/** The name of a weekday (0 = Sunday … 6 = Saturday). */
export function weekdayName(day: number, lang: string, style: "long" | "short" = "long"): string {
  // 2023-01-01 was a Sunday
  return new Intl.DateTimeFormat(locale(lang), { weekday: style, timeZone: "UTC" }).format(
    new Date(Date.UTC(2023, 0, 1 + day)),
  );
}

/** "7 PM" for hour 19; hours past midnight wrap (24 → 12 AM). */
export function hourLabel(hour: number, lang: string): string {
  return new Intl.DateTimeFormat(locale(lang), {
    hour: "numeric",
    hour12: true,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2023, 0, 1, hour % 24)));
}

/** A `yyyy-MM-dd` date, written out ("Oct 12, 2026"). */
export function dateLabel(date: string, lang: string, withYear = true): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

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
