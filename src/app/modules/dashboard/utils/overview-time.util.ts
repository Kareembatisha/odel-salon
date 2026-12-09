const SALON_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

/**
 * "7:20 PM" from a salon-local time string ("2026-10-18T19:20:00").
 *
 * The API sends Cairo time without an offset, so the digits ARE the wall-clock time: they are read
 * as they are and formatted as UTC, which keeps the browser's time zone out of it. An empty
 * string for `null` or anything unreadable.
 */
export function salonTime(value: string | null, lang: string): string {
  const match = value ? SALON_DATE_TIME.exec(value) : null;
  if (!match) return "";

  const [, y, mo, d, h, mi] = match.map(Number);
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(Date.UTC(y, mo - 1, d, h, mi)));
}
