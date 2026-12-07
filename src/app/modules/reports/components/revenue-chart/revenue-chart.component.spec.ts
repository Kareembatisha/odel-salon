import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { beforeEach, describe, expect, it } from "vitest";

import { RevenueGranularity, RevenueReport } from "../../model/report.model";
import { RevenueChartComponent } from "./revenue-chart.component";

const bar = (date: string, revenue: number, isClosed = false) => ({ date, revenue, isClosed });

const WEEK: RevenueReport = {
  granularity: RevenueGranularity.Daily,
  bars: [
    bar("2026-10-12", 7350),
    bar("2026-10-13", 6900),
    bar("2026-10-14", 7120),
    bar("2026-10-15", 11550),
    bar("2026-10-16", 0, true),
    bar("2026-10-17", 10980),
    bar("2026-10-18", 8400),
  ],
  best: bar("2026-10-15", 11550),
  busiestDays: [4, 6],
  closedDays: [5],
};

describe("RevenueChartComponent", () => {
  let fixture: ComponentFixture<RevenueChartComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const bars = () => Array.from(el().querySelectorAll<HTMLElement>(".bar"));
  const fill = (b: HTMLElement) => b.querySelector<HTMLElement>(".bar__fill")!;

  function render(revenue: RevenueReport) {
    fixture = TestBed.createComponent(RevenueChartComponent);
    fixture.componentRef.setInput("revenue", revenue);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RevenueChartComponent, TranslateModule.forRoot()] });
    TestBed.inject(TranslateService).use("en");
  });

  it("draws one bar per day, the tallest at full height and the others against it", () => {
    render(WEEK);

    expect(bars()).toHaveLength(7);
    expect(fill(bars()[3]).style.height).toBe("100%");
    expect(fill(bars()[0]).style.height).toBe("64%"); // 7350 / 11550
  });

  it("draws a closed day as a short grey stub, not a missing bar", () => {
    render(WEEK);
    const closed = bars()[4];

    expect(closed.classList).toContain("bar--closed");
    expect(fill(closed).style.height).toBe("6%");
  });

  it("marks the best bar", () => {
    render(WEEK);

    expect(bars().filter((b) => b.classList.contains("bar--best"))).toHaveLength(1);
    expect(bars()[3].classList).toContain("bar--best");
  });

  it("names every bar for hover and screen readers, with the amount (or 'closed')", () => {
    render(WEEK);

    expect(bars()[3].getAttribute("aria-label")).toContain("Oct 15, 2026");
    expect(bars()[3].getAttribute("aria-label")).toContain("11,550");
    expect(bars()[4].getAttribute("aria-label")).toContain("REPORTS.REVENUE.CLOSED");
  });

  it("labels each day of a short period with its day of the month", () => {
    render(WEEK);
    const labels = bars().map((b) => b.querySelector(".bar__label")!.textContent);

    expect(labels).toEqual(["12", "13", "14", "15", "16", "17", "18"]);
  });

  it("skips labels when there are many bars, so they never collide", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      bar(`2026-09-${String(i + 1).padStart(2, "0")}`, 100 + i),
    );
    render({ ...WEEK, bars: many, best: many[29] });
    const shown = bars().filter((b) => !b.querySelector(".bar__label--hidden"));

    expect(bars()).toHaveLength(30);
    expect(shown.length).toBeLessThanOrEqual(12);
    expect(shown.length).toBeGreaterThan(5);
  });

  it("labels a long period's bars with the month", () => {
    render({
      granularity: RevenueGranularity.Monthly,
      bars: [bar("2026-08-01", 1000), bar("2026-09-01", 2000)],
      best: bar("2026-09-01", 2000),
      busiestDays: [],
      closedDays: [],
    });

    expect(bars().map((b) => b.querySelector(".bar__label")!.textContent)).toEqual(["Aug", "Sep"]);
  });

  it("notes the best day, the busiest weekdays and the closed weekdays", () => {
    render(WEEK);
    const notes = el().querySelector(".notes")!.textContent!;

    expect(notes).toContain("REPORTS.REVENUE.BEST");
    expect(notes).toContain("REPORTS.REVENUE.BUSIEST");
    expect(notes).toContain("REPORTS.REVENUE.CLOSED_DAYS");
  });

  it("says there is no revenue, with no best-day note, when there isn't any", () => {
    render({
      ...WEEK,
      bars: WEEK.bars.map((b) => bar(b.date, 0, b.isClosed)),
      best: null,
      busiestDays: [],
    });

    expect(el().querySelector(".note--empty")).not.toBeNull();
    expect(el().querySelector(".notes")!.textContent).not.toContain("REPORTS.REVENUE.BEST");
    expect(bars().every((b) => !b.classList.contains("bar--best"))).toBe(true);
  });

  it("keeps the timeline left to right in both directions", () => {
    render(WEEK);

    expect(getComputedStyle(el().querySelector(".chart")!).direction).toBe("ltr");
  });
});
