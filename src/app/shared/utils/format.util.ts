import { formatPrice } from "./price.util";

export const locale = (lang: string): string => (lang === "ar" ? "ar-EG" : "en-US");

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
