import { BranchWorkingHour } from "@modules/branches/model/branch.model";
import { addDays, cairoToday } from "@shared/utils/salon-date.util";
import { BarberTimeOff, BarberWorkingDay } from "../model/barber.model";

/**
 * Pure rules of a barber's week and leave, shared by the screens and the mock repositories.
 * Times are minutes from midnight of the WORKING day, so a value above 1440 is "after midnight".
 */

export const WEEK_ORDER: readonly number[] = [6, 0, 1, 2, 3, 4, 5];
const DAY = 1440;

export interface MinuteRange {
  start: number;
  end: number;
}

/** "16:30:00" → 990. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** An end at or before the start runs past midnight. */
export function toRange(startTime: string, endTime: string): MinuteRange {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  return { start, end: end <= start ? end + DAY : end };
}

export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The default week: every day at the branch hours. */
export function defaultWeek(): BarberWorkingDay[] {
  return WEEK_ORDER.map((dayOfWeek) => ({
    dayOfWeek,
    isWorking: true,
    startTime: null,
    endTime: null,
  }));
}

export function isDefaultWeek(days: BarberWorkingDay[]): boolean {
  return days.every((d) => d.isWorking && d.startTime === null && d.endTime === null);
}

/** The branch's opening hours on a weekday, or null when it is closed. */
export function branchRange(hours: BranchWorkingHour[], dayOfWeek: number): MinuteRange | null {
  const day = hours.find((h) => h.dayOfWeek === dayOfWeek);
  return day?.isOpen && day.openTime && day.closeTime ? toRange(day.openTime, day.closeTime) : null;
}

/**
 * The same hours with every closed day open round the clock. For the mocks' booking checks: their
 * seed books days the branch is closed, and a booking that exists must still count.
 */
export function openEveryDay(hours: BranchWorkingHour[]): BranchWorkingHour[] {
  return hours.map((h) =>
    h.isOpen ? h : { ...h, isOpen: true, openTime: "00:00:00", closeTime: "00:00:00" },
  );
}

/** The barber's hours on a weekday, or null on a day off / closed branch. */
export function barberRange(
  week: BarberWorkingDay[],
  hours: BranchWorkingHour[],
  dayOfWeek: number,
): MinuteRange | null {
  const branch = branchRange(hours, dayOfWeek);
  const own = week.find((d) => d.dayOfWeek === dayOfWeek);
  if (!branch || own?.isWorking === false) return null;
  return own?.startTime && own.endTime ? toRange(own.startTime, own.endTime) : branch;
}

/** Own hours must lie inside the branch hours of that day. */
export function isInside(inner: MinuteRange, outer: MinuteRange): boolean {
  return inner.start >= outer.start && inner.end <= outer.end;
}

/** The bookable stretches of a barber on a date: the day's hours minus leave. */
export function workingWindows(
  date: string,
  week: BarberWorkingDay[],
  hours: BranchWorkingHour[],
  leaves: BarberTimeOff[],
): MinuteRange[] {
  const day = barberRange(week, hours, weekdayOf(date));
  if (!day) return [];

  let windows = [day];
  for (const leave of leaves) {
    if (date < leave.fromDate || date > leave.toDate) continue;
    if (!leave.startTime || !leave.endTime) return [];

    const away = toRange(leave.startTime, leave.endTime);
    // Hours earlier than the opening belong to the part of the day after midnight.
    if (away.end <= day.start) {
      away.start += DAY;
      away.end += DAY;
    }
    windows = windows.flatMap((w) =>
      away.end <= w.start || away.start >= w.end
        ? [w]
        : [
            { start: w.start, end: away.start },
            { start: away.end, end: w.end },
          ].filter((part) => part.end > part.start),
    );
  }
  return windows;
}

const cairoClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * The salon's working day: after midnight it is still "yesterday" while yesterday's hours run.
 */
export function salonWorkingDay(hours: BranchWorkingHour[], now: Date = new Date()): string {
  const today = cairoToday(now);
  const yesterday = addDays(today, -1);
  const range = branchRange(hours, weekdayOf(yesterday));
  const minutes = toMinutes(cairoClock.format(now));
  return range && minutes + DAY < range.end ? yesterday : today;
}

/** 990 → "4:30 PM" / "٤:٣٠ م"; past-midnight minutes wrap. */
export function formatMinutes(minutes: number, lang: string): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(Date.UTC(2000, 0, 1, 0, minutes % DAY)));
}

export function formatRange(range: MinuteRange, lang: string): string {
  return `${formatMinutes(range.start, lang)} – ${formatMinutes(range.end, lang)}`;
}

export function weekdayName(dayOfWeek: number, lang: string): string {
  // 2023-01-01 was a Sunday (0).
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
    timeZone: "UTC",
    weekday: "long",
  }).format(new Date(Date.UTC(2023, 0, 1 + dayOfWeek)));
}

export interface WeekError {
  key: "TIMES_INVALID" | "OUTSIDE_BRANCH_HOURS";
  dayOfWeek: number;
}

/** The first day the server would refuse, or null. Branch hours are checked only when known. */
export function weekError(
  days: BarberWorkingDay[],
  hours: BranchWorkingHour[] | null,
): WeekError | null {
  for (const day of days) {
    if (!day.isWorking || (day.startTime === null && day.endTime === null)) continue;
    const { dayOfWeek } = day;
    if (!day.startTime || !day.endTime || day.startTime === day.endTime) {
      return { key: "TIMES_INVALID", dayOfWeek };
    }
    if (hours) {
      const branch = branchRange(hours, dayOfWeek);
      if (!branch || !isInside(toRange(day.startTime, day.endTime), branch)) {
        return { key: "OUTSIDE_BRANCH_HOURS", dayOfWeek };
      }
    }
  }
  return null;
}
