import { TranslateDefaultParser } from "@ngx-translate/core";

/** A bare number in the digits of the page's language; English stays exactly as written. */
export function localDigits(value: number): string {
  if (document.documentElement.lang !== "ar") return String(value);
  return new Intl.NumberFormat("ar-EG", { useGrouping: false }).format(value);
}

/**
 * Numbers passed into a translation ("{{count}} cases") are written in the digits of the page's
 * language. No grouping, so an id stays an id. Text params are left as they are.
 */
export class LocalizedDigitsParser extends TranslateDefaultParser {
  protected override formatValue(value: unknown): string | undefined {
    if (typeof value === "number") return localDigits(value);
    return super.formatValue(value);
  }
}
