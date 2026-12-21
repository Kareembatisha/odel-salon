/** Placeholder shown where a branch has no price / duration yet. */
export const NO_VALUE = "—";

/**
 * "EGP 120" / "EGP 99.50" — whole pounds without decimals, otherwise 2 decimals.
 * `null` (unpriced, or no home price) renders as an em dash.
 */
export function formatPrice(
  value: number | null | undefined,
  lang: string,
  currency: string,
): string {
  if (value === null || value === undefined) return NO_VALUE;
  const number = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${currency} ${number}`;
}

/** A plain number in the digits of the language: "٣٠" in Arabic. */
export function formatCount(value: number, lang: string): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US").format(value);
}

/** "30 min" / "1 h 30 min" — pass the translated unit labels. */
export function formatDuration(
  minutes: number | null | undefined,
  units: { h: string; min: string },
  lang: string,
): string {
  if (minutes === null || minutes === undefined) return NO_VALUE;
  const h = formatCount(Math.floor(minutes / 60), lang);
  const m = formatCount(minutes % 60, lang);
  if (minutes < 60) return `${m} ${units.min}`;
  return minutes % 60 === 0 ? `${h} ${units.h}` : `${h} ${units.h} ${m} ${units.min}`;
}
