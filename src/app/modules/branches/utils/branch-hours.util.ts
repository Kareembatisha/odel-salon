import { BranchDayOfWeek, BranchWorkingHour } from "../model/branch.model";
import { BRANCH_DAYS } from "./branch-form.factory";

/** Working hours in the display order of the form (Saturday → Friday), whatever order the API used. */
export function sortWorkingHours(hours: BranchWorkingHour[]): BranchWorkingHour[] {
  const order = (h: BranchWorkingHour) => BRANCH_DAYS.indexOf(h.dayOfWeek);

  return [...hours].sort((a, b) => order(a) - order(b));
}

/** `HH:mm:ss` → `HH:mm`. */
export function shortTime(time: string | null): string {
  return time ? time.substring(0, 5) : "";
}

/** True when an open day closes at or before its opening time, i.e. after midnight. */
export function closesNextDay(hour: BranchWorkingHour): boolean {
  if (!hour.isOpen || !hour.openTime || !hour.closeTime) return false;

  return shortTime(hour.closeTime) <= shortTime(hour.openTime);
}

/** Translation key of a day's name (`BRANCHES.DAYS.Saturday`). */
export function dayKey(day: BranchDayOfWeek): string {
  return `BRANCHES.DAYS.${BranchDayOfWeek[day]}`;
}

// ── Open now ─────────────────────────────────────────────

/** Day number (Sunday = 0) and minutes since midnight on the Cairo clock — the branch's own time. */
export function cairoClock(now: Date = new Date()): { day: BranchDayOfWeek; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return {
    day: Math.max(0, days.indexOf(get("weekday"))) as BranchDayOfWeek,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

function toMinutes(time: string | null): number {
  const [h, m] = shortTime(time).split(":").map(Number);

  return h * 60 + m;
}

/**
 * Where the branch is right now, read from its working hours on the Cairo clock:
 *  - `open`    until `time` (HH:mm);
 *  - `closed`  and opens today at `time` (null when today's hours are over);
 *  - `dayOff`  today is a day off.
 * An overnight shift (closes after midnight) counts for the day it started on.
 */
export type BranchOpenState =
  | { status: "open"; time: string }
  | { status: "closed"; time: string | null }
  | { status: "dayOff"; time: null };

export function branchOpenState(
  hours: BranchWorkingHour[],
  now: Date = new Date(),
): BranchOpenState {
  const { day, minutes } = cairoClock(now);
  const byDay = (d: number) => hours.find((h) => h.dayOfWeek === d);

  // Yesterday's overnight shift may still be running this morning.
  const yesterday = byDay((day + 6) % 7);
  if (yesterday && closesNextDay(yesterday) && minutes < toMinutes(yesterday.closeTime)) {
    return { status: "open", time: shortTime(yesterday.closeTime) };
  }

  const today = byDay(day);
  if (!today || !today.isOpen || !today.openTime || !today.closeTime) {
    return { status: "dayOff", time: null };
  }

  const open = toMinutes(today.openTime);
  if (minutes < open) return { status: "closed", time: shortTime(today.openTime) };
  if (closesNextDay(today) || minutes < toMinutes(today.closeTime)) {
    return { status: "open", time: shortTime(today.closeTime) };
  }

  return { status: "closed", time: null };
}
