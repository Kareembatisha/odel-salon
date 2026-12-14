import { describe, expect, it, vi } from "vitest";

import { RevenueGranularity } from "../model/report.model";
import { filenameFromDisposition, downloadBlob } from "./report-download.util";
import { barHeight, barLabel, heatLevel, isGoodChange } from "./report-format.util";
import {
  dateLabel,
  hourLabel,
  percent,
  signedPercent,
  weekdayName,
} from "@shared/utils/format.util";

describe("report formatting", () => {
  it("writes percents with one decimal and a real minus", () => {
    expect(percent(4.8, "en")).toBe("4.8%");
    expect(percent(9, "en")).toBe("9.0%");
    expect(signedPercent(9, "en")).toBe("+9.0%");
    expect(signedPercent(-0.4, "en")).toBe("−0.4%");
    expect(signedPercent(0, "en")).toBe("0.0%");
  });

  it("names weekdays from 0 = Sunday, in both languages", () => {
    expect(weekdayName(0, "en")).toBe("Sunday");
    expect(weekdayName(6, "en")).toBe("Saturday");
    expect(weekdayName(4, "en", "short")).toBe("Thu");
    expect(weekdayName(0, "ar")).toBe("الأحد");
  });

  it("writes an hour of the day, wrapping past midnight", () => {
    expect(hourLabel(19, "en")).toMatch(/7\s?PM/);
    expect(hourLabel(10, "en")).toMatch(/10\s?AM/);
    expect(hourLabel(24, "en")).toMatch(/12\s?AM/);
    expect(hourLabel(1, "en")).toMatch(/1\s?AM/);
  });

  it("writes a date, with or without the year", () => {
    expect(dateLabel("2026-10-12", "en")).toBe("Oct 12, 2026");
    expect(dateLabel("2026-10-12", "en", false)).toBe("Oct 12");
  });

  it("labels a bar with the day of the month, or the month's name", () => {
    const bar = { date: "2026-10-05", revenue: 1, isClosed: false };

    expect(barLabel(bar, RevenueGranularity.Daily, "en")).toBe("5");
    expect(barLabel({ ...bar, date: "2026-10-01" }, RevenueGranularity.Monthly, "en")).toBe("Oct");
  });

  it("scales bars against the tallest, never thinner than 2% when there is revenue", () => {
    expect(barHeight(50, 100)).toBe(50);
    expect(barHeight(100, 100)).toBe(100);
    expect(barHeight(1, 10000)).toBe(2);
    expect(barHeight(0, 100)).toBe(0);
    expect(barHeight(10, 0)).toBe(0);
  });

  it("shades a heat-map cell from 0 (nothing) to 4 (the busiest)", () => {
    expect(heatLevel(0, 14)).toBe(0);
    expect(heatLevel(1, 14)).toBe(1);
    expect(heatLevel(7, 14)).toBe(2);
    expect(heatLevel(10, 14)).toBe(3);
    expect(heatLevel(14, 14)).toBe(4);
    expect(heatLevel(5, 0)).toBe(0);
  });

  it("knows which way a change is good", () => {
    expect(isGoodChange(9, true)).toBe(true);
    expect(isGoodChange(-9, true)).toBe(false);
    expect(isGoodChange(-0.4, false)).toBe(true); // a lower missed rate is better
    expect(isGoodChange(0.4, false)).toBe(false);
  });
});

describe("filenameFromDisposition", () => {
  it("reads the plain and the quoted form", () => {
    expect(
      filenameFromDisposition("attachment; filename=OdelSalon_Report_2026-09-19_2026-10-18.pdf"),
    ).toBe("OdelSalon_Report_2026-09-19_2026-10-18.pdf");
    expect(filenameFromDisposition('attachment; filename="Report.xlsx"')).toBe("Report.xlsx");
  });

  it("prefers the encoded form (filename*=UTF-8'')", () => {
    expect(
      filenameFromDisposition(
        "attachment; filename=x.pdf; filename*=UTF-8''%D8%AA%D9%82%D8%B1%D9%8A%D8%B1.pdf",
      ),
    ).toBe("تقرير.pdf");
  });

  it("is null when there is no header or no filename", () => {
    expect(filenameFromDisposition(null)).toBeNull();
    expect(filenameFromDisposition("")).toBeNull();
    expect(filenameFromDisposition("attachment")).toBeNull();
  });
});

describe("downloadBlob", () => {
  it("saves the blob under the given name through a temporary link, then cleans up", () => {
    vi.useFakeTimers();
    const url = "blob:test";
    const create = vi.fn(() => url);
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    let clicked: HTMLAnchorElement | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked = this;
    });

    downloadBlob(new Blob(["x"]), "Report.pdf");

    expect(create).toHaveBeenCalled();
    expect(clicked!.download).toBe("Report.pdf");
    expect(clicked!.href).toBe(url);
    expect(document.body.contains(clicked!)).toBe(false);
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith(url);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
});
