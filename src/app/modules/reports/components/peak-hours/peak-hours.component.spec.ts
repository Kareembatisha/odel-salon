import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LanguageService } from "@core/services/language.service";
import { PeakHours } from "../../model/report.model";
import { PeakHoursComponent } from "./peak-hours.component";

const PEAK: PeakHours = {
  hours: [18, 19, 20, 21],
  days: [
    { dayOfWeek: 6, counts: [8, 11, 12, 9] },
    { dayOfWeek: 4, counts: [10, 13, 14, 0] },
  ],
  maxCount: 14,
  busiestDay: 4,
  peakFromHour: 19,
  peakToHour: 21,
};

describe("PeakHoursComponent", () => {
  let fixture: ComponentFixture<PeakHoursComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(el().querySelectorAll<HTMLElement>("tbody tr"));
  const cells = (row: HTMLElement) => Array.from(row.querySelectorAll<HTMLElement>("td"));

  function render(peak: PeakHours) {
    fixture = TestBed.createComponent(PeakHoursComponent);
    fixture.componentRef.setInput("peakHours", peak);
    fixture.detectChanges();
  }

  afterEach(() => localStorage.clear());

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PeakHoursComponent, TranslateModule.forRoot()] });
    TestBed.inject(TranslateService).use("en");
  });

  it("writes the counts with the language's digits (no Western digits in Arabic)", () => {
    TestBed.inject(LanguageService).setLang("ar");
    render(PEAK);

    const counts = Array.from(el().querySelectorAll(".heat__count")).map((c) => c.textContent);
    expect(counts).toEqual(["٨", "١١", "١٢", "٩", "١٠", "١٣", "١٤", ""]);
  });

  it("is a real table: a column per hour, a row per day, Saturday first", () => {
    render(PEAK);

    expect(el().querySelectorAll("thead th")).toHaveLength(5); // the day column + 4 hours
    expect(rows().map((r) => r.querySelector("th")!.textContent)).toEqual(["Saturday", "Thursday"]);
    expect(cells(rows()[0])).toHaveLength(4);
  });

  it("labels the hours of the day", () => {
    render(PEAK);
    const hours = Array.from(el().querySelectorAll(".heat__hour")).map((h) =>
      h.textContent!.replace(/\s/g, " ").trim(),
    );

    expect(hours[1]).toMatch(/7\s?PM/);
  });

  it("shades each cell by its count against the busiest cell", () => {
    render(PEAK);
    const level = (row: number, col: number) =>
      [...cells(rows()[row])[col].classList].find((c) => c.startsWith("lvl-"));

    expect(level(1, 2)).toBe("lvl-4"); // 14 / 14, the busiest
    expect(level(0, 0)).toBe("lvl-3"); // 8 / 14
    expect(level(1, 3)).toBe("lvl-0"); // nothing
  });

  it("shows the count of a busy cell and nothing in an empty one", () => {
    render(PEAK);

    expect(cells(rows()[1])[2].querySelector(".heat__count")!.textContent!.trim()).toBe("14");
    expect(cells(rows()[1])[3].querySelector(".heat__count")!.textContent!.trim()).toBe("");
  });

  it("names every cell in words for screen readers", () => {
    render(PEAK);

    expect(cells(rows()[1])[2].textContent).toContain("REPORTS.PEAK.CELL");
    expect(cells(rows()[1])[2].getAttribute("title")).toContain("REPORTS.PEAK.CELL");
  });

  it("says the busiest day and the peak hours", () => {
    render(PEAK);
    const summary = el().querySelector(".summary")!.textContent!;

    expect(summary).toContain("REPORTS.PEAK.BUSIEST_DAY");
    expect(summary).toContain("REPORTS.PEAK.PEAK_HOURS");
  });

  it("shows a message instead of an empty grid when there are no bookings", () => {
    render({
      ...PEAK,
      maxCount: 0,
      busiestDay: null,
      peakFromHour: null,
      peakToHour: null,
      days: PEAK.days.map((d) => ({ ...d, counts: [0, 0, 0, 0] })),
    });

    expect(el().querySelector("table")).toBeNull();
    expect(el().textContent).toContain("REPORTS.PEAK.EMPTY");
  });
});
