import { describe, expect, it } from "vitest";

import { ReportPeriod } from "../model/report.model";
import {
  daysBetween,
  eachDay,
  resolvePeriod,
  validateCustomRange,
  weekdayOf,
} from "./report-range.util";

const TODAY = "2026-10-18";

describe("validateCustomRange", () => {
  it("accepts a real range of up to 366 days", () => {
    expect(validateCustomRange("2026-10-01", "2026-10-18")).toBe("ok");
    expect(validateCustomRange("2026-10-18", "2026-10-18")).toBe("ok");
    expect(validateCustomRange("2025-10-18", "2026-10-18")).toBe("ok"); // 366 days inclusive
  });

  it("needs both dates (whitespace counts as empty)", () => {
    expect(validateCustomRange("", "2026-10-18")).toBe("required");
    expect(validateCustomRange("2026-10-01", "  ")).toBe("required");
  });

  it("rejects dates that don't exist", () => {
    expect(validateCustomRange("2026-02-30", "2026-03-05")).toBe("invalid");
    expect(validateCustomRange("10/01/2026", "2026-10-18")).toBe("invalid");
  });

  it("rejects an end before the start", () => {
    expect(validateCustomRange("2026-10-18", "2026-10-17")).toBe("order");
  });

  it("rejects more than 366 days", () => {
    expect(validateCustomRange("2025-10-17", "2026-10-18")).toBe("tooLong");
  });
});

describe("resolvePeriod", () => {
  it("Today: today, compared with yesterday", () => {
    expect(resolvePeriod(ReportPeriod.Today, undefined, undefined, TODAY)).toEqual({
      from: TODAY,
      to: TODAY,
      previousFrom: "2026-10-17",
      previousTo: "2026-10-17",
    });
  });

  it("Last 7 days: the 7 days ending today, compared with the 7 before (the contract's example)", () => {
    expect(resolvePeriod(ReportPeriod.Last7Days, undefined, undefined, TODAY)).toEqual({
      from: "2026-10-12",
      to: "2026-10-18",
      previousFrom: "2026-10-05",
      previousTo: "2026-10-11",
    });
  });

  it("Last 30 days: 30 days ending today, and the 30 before", () => {
    const r = resolvePeriod(ReportPeriod.Last30Days, undefined, undefined, TODAY);

    expect(daysBetween(r.from, r.to) + 1).toBe(30);
    expect(daysBetween(r.previousFrom, r.previousTo) + 1).toBe(30);
    expect(r.previousTo).toBe("2026-09-18");
    expect(r.from).toBe("2026-09-19");
  });

  it("This year: Jan 1 to today, compared with the same part of last year", () => {
    expect(resolvePeriod(ReportPeriod.ThisYear, undefined, undefined, TODAY)).toEqual({
      from: "2026-01-01",
      to: TODAY,
      previousFrom: "2025-01-01",
      previousTo: "2025-10-18",
    });
  });

  it("This year on Feb 29 compares with Feb 28 of the year before", () => {
    expect(
      resolvePeriod(ReportPeriod.ThisYear, undefined, undefined, "2028-02-29").previousTo,
    ).toBe("2027-02-28");
  });

  it("Custom: the dates given, compared with the same number of days right before", () => {
    expect(resolvePeriod(ReportPeriod.Custom, "2026-10-10", "2026-10-14", TODAY)).toEqual({
      from: "2026-10-10",
      to: "2026-10-14",
      previousFrom: "2026-10-05",
      previousTo: "2026-10-09",
    });
  });
});

describe("date helpers", () => {
  it("counts the days between two dates", () => {
    expect(daysBetween("2026-10-12", "2026-10-18")).toBe(6);
    expect(daysBetween("2026-10-18", "2026-10-18")).toBe(0);
    expect(daysBetween("2026-02-28", "2026-03-01")).toBe(1);
  });

  it("lists every day, inclusive", () => {
    expect(eachDay("2026-10-30", "2026-11-02")).toEqual([
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
    ]);
  });

  it("gives the weekday with 0 = Sunday", () => {
    expect(weekdayOf("2026-10-18")).toBe(0); // Sunday
    expect(weekdayOf("2026-10-16")).toBe(5); // Friday
    expect(weekdayOf("2026-10-17")).toBe(6); // Saturday
  });
});
