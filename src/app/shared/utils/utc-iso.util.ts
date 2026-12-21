/**
 * The API sends audit times (created, cancelled, paid...) in UTC without a "Z"; add it so they aren't
 * read as the browser's local time. A date without a time is left as it is. Never use this for booking
 * start times: those are salon-local.
 */
export function asUtcIso(iso: string): string {
  if (!iso.includes("T") || /(Z|[+-]\d{2}:?\d{2})$/i.test(iso)) return iso;
  return `${iso}Z`;
}
