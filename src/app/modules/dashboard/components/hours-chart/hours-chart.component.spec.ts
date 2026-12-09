import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { beforeEach, describe, expect, it } from "vitest";

import en from "../../../../../assets/i18n/en.json";
import { OverviewHourItem, OverviewHourState } from "../../model/overview.model";
import { HoursChartComponent } from "./hours-chart.component";

describe("HoursChartComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HoursChartComponent, TranslateModule.forRoot()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
  });

  function render(items: OverviewHourItem[]): HTMLElement {
    const fixture = TestBed.createComponent(HoursChartComponent);
    fixture.componentRef.setInput("items", items);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it("draws one column per hour it is given — no missing hour is filled in", () => {
    const el = render([
      { hour: 10, count: 1, state: OverviewHourState.Past },
      { hour: 19, count: 6, state: OverviewHourState.Current },
      { hour: 23, count: 1, state: OverviewHourState.Upcoming },
    ]);

    expect(el.querySelectorAll(".col")).toHaveLength(3);
  });

  it("marks past, current and upcoming hours, and sizes the bars against the busiest", () => {
    const el = render([
      { hour: 18, count: 3, state: OverviewHourState.Past },
      { hour: 19, count: 6, state: OverviewHourState.Current },
      { hour: 20, count: 0, state: OverviewHourState.Upcoming },
    ]);
    const cols = Array.from(el.querySelectorAll<HTMLElement>(".col"));

    expect(cols.map((c) => c.className)).toEqual([
      expect.stringContaining("col--past"),
      expect.stringContaining("col--current"),
      expect.stringContaining("col--upcoming"),
    ]);
    const heights = cols.map((c) => c.querySelector<HTMLElement>(".col__bar")!.style.height);
    expect(heights).toEqual(["50%", "100%", "0%"]);
  });

  it("says what each hour holds for screen readers", () => {
    const el = render([{ hour: 19, count: 6, state: OverviewHourState.Current }]);
    expect(el.querySelector(".col")?.getAttribute("aria-label")).toBe("7 PM: 6");
  });
});
