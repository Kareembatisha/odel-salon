const MIN_MS = 60_000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;

/** `{ key, count }` for a translated "x minutes/hours/days ago" label, or just-now when under a minute. */
export function notificationAgeLabel(
  createdAtUtcNoZ: string,
  now: Date = new Date(),
): { key: string; count: number } {
  const createdAt = new Date(`${createdAtUtcNoZ}Z`);
  const ms = Math.max(0, now.getTime() - createdAt.getTime());

  if (ms < MIN_MS) return { key: "NOTIFICATIONS.TIME.JUST_NOW", count: 0 };
  if (ms < HOUR_MS) return { key: "NOTIFICATIONS.TIME.MINUTES_AGO", count: Math.floor(ms / MIN_MS) };
  if (ms < DAY_MS) return { key: "NOTIFICATIONS.TIME.HOURS_AGO", count: Math.floor(ms / HOUR_MS) };
  return { key: "NOTIFICATIONS.TIME.DAYS_AGO", count: Math.floor(ms / DAY_MS) };
}
