import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it } from "vitest";

import { SlideIndicatorDirective } from "./slide-indicator.directive";

@Component({
  standalone: true,
  imports: [SlideIndicatorDirective],
  template: `
    <div class="row" odlSlider=".on">
      @for (o of options; track o) {
        <button type="button" [class.on]="o === active()">{{ o }}</button>
      }
    </div>
  `,
})
class Host {
  options = ["a", "b", "c"];
  active = signal<string | null>("a");
}

describe("SlideIndicatorDirective", () => {
  let fixture: ComponentFixture<Host>;
  const row = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(".row")!;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Host] });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it("marks its host and publishes the active item's box", () => {
    expect(row().classList.contains("odl-slider")).toBe(true);
    expect(row().classList.contains("odl-slider--on")).toBe(true);
    for (const name of ["--slide-x", "--slide-y", "--slide-w", "--slide-h"]) {
      expect(row().style.getPropertyValue(name)).toMatch(/px$/);
    }
  });

  it("hides the indicator while no item is active", async () => {
    fixture.componentInstance.active.set(null);
    fixture.detectChanges();
    // the re-measure runs on the next animation frame, after the mutation is observed
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(row().classList.contains("odl-slider--on")).toBe(false);
  });
});
