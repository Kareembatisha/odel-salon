import { describe, expect, it } from "vitest";

import { BranchWorkingHour } from "@modules/branches/model/branch.model";
import { BarberTimeOff } from "../model/barber.model";
import {
  defaultWeek,
  formatMinutes,
  isDefaultWeek,
  salonWorkingDay,
  toRange,
  weekError,
  workingWindows,
} from "./barber-schedule.util";

/** Open every day 12:00 → 02:00 (past midnight), except Friday. */
const HOURS: BranchWorkingHour[] = defaultWeek().map((d) => ({
  dayOfWeek: d.dayOfWeek,
  isOpen: d.dayOfWeek !== 5,
  openTime: d.dayOfWeek !== 5 ? "12:00:00" : null,
  closeTime: d.dayOfWeek !== 5 ? "02:00:00" : null,
}));

// 2026-12-24 is a Thursday, 2026-12-25 a Friday.
const THURSDAY = "2026-12-24";
const FRIDAY = "2026-12-25";

const leave = (over: Partial<BarberTimeOff>): BarberTimeOff => ({
  id: 1,
  fromDate: THURSDAY,
  toDate: THURSDAY,
  startTime: null,
  endTime: null,
  reason: null,
  createdAt: "",
  ...over,
});

const windows = (leaves: BarberTimeOff[], week = defaultWeek(), date = THURSDAY) =>
  workingWindows(date, week, HOURS, leaves).map((w) => [w.start, w.end]);

describe("barber schedule rules", () => {
  it("reads an end at or before the start as past midnight", () => {
    expect(toRange("16:00:00", "00:00:00")).toEqual({ start: 960, end: 1440 });
    expect(toRange("12:00:00", "02:00:00")).toEqual({ start: 720, end: 1560 });
  });

  it("follows the branch hours by default and is empty when the branch is closed", () => {
    expect(windows([])).toEqual([[720, 1560]]);
    expect(windows([], defaultWeek(), FRIDAY)).toEqual([]);
  });

  it("uses own hours, and nothing on the weekly day off", () => {
    const own = defaultWeek().map((d) => ({ ...d, startTime: "16:00:00", endTime: "22:00:00" }));
    const off = defaultWeek().map((d) => ({ ...d, isWorking: false }));
    expect(windows([], own)).toEqual([[960, 1320]]);
    expect(windows([], off)).toEqual([]);
  });

  it("takes a whole-day leave out, and splits the day around some hours", () => {
    expect(windows([leave({})])).toEqual([]);
    expect(windows([leave({ startTime: "15:00:00", endTime: "18:00:00" })])).toEqual([
      [720, 900],
      [1080, 1560],
    ]);
  });

  it("puts hours after midnight on the day that started them", () => {
    expect(windows([leave({ startTime: "00:00:00", endTime: "02:00:00" })])).toEqual([[720, 1440]]);
  });

  it("is still yesterday after midnight while yesterday's hours run", () => {
    // 01:00 in Cairo on Friday 25 December (UTC+2): Thursday closes at 02:00.
    expect(salonWorkingDay(HOURS, new Date("2026-12-24T23:00:00Z"))).toBe(THURSDAY);
    expect(salonWorkingDay(HOURS, new Date("2026-12-25T08:00:00Z"))).toBe(FRIDAY);
  });

  it("finds the first day the server would refuse", () => {
    expect(weekError(defaultWeek(), HOURS)).toBeNull();
    const early = defaultWeek().map((d) =>
      d.dayOfWeek === 4 ? { ...d, startTime: "09:00:00", endTime: "14:00:00" } : d,
    );
    expect(weekError(early, HOURS)).toEqual({ key: "OUTSIDE_BRANCH_HOURS", dayOfWeek: 4 });
    const half = defaultWeek().map((d) =>
      d.dayOfWeek === 1 ? { ...d, startTime: "13:00:00" } : d,
    );
    expect(weekError(half, null)).toEqual({ key: "TIMES_INVALID", dayOfWeek: 1 });
  });

  it("knows the default week and writes times in the page's language", () => {
    expect(isDefaultWeek(defaultWeek())).toBe(true);
    expect(formatMinutes(1500, "en")).toBe("1:00 AM");
  });
});
