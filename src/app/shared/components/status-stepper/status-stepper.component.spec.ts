import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { StatusStepperComponent } from "./status-stepper.component";

describe("StatusStepperComponent", () => {
  const render = (current: number, complete = false) => {
    const fixture = TestBed.createComponent(StatusStepperComponent);
    fixture.componentRef.setInput("steps", ["Waiting", "Confirmed", "Started", "Completed"]);
    fixture.componentRef.setInput("current", current);
    fixture.componentRef.setInput("complete", complete);
    fixture.componentRef.setInput("label", "Booking progress");
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const states = (el: HTMLElement) =>
    Array.from(el.querySelectorAll("li")).map((li) =>
      li.classList.contains("stepper__step--done")
        ? "done"
        : li.classList.contains("stepper__step--current")
          ? "current"
          : "todo",
    );

  it("is an ordered list named for a screen reader", () => {
    const el = render(0);

    expect(el.querySelector("ol")?.getAttribute("aria-label")).toBe("Booking progress");
    expect(Array.from(el.querySelectorAll(".stepper__label")).map((l) => l.textContent)).toEqual([
      "Waiting",
      "Confirmed",
      "Started",
      "Completed",
    ]);
  });

  it("ticks the steps before the current one, highlights it and mutes the rest", () => {
    expect(states(render(2))).toEqual(["done", "done", "current", "todo"]);
    expect(states(render(0))).toEqual(["current", "todo", "todo", "todo"]);
  });

  it("marks only the current step with aria-current", () => {
    const el = render(1);

    expect(
      Array.from(el.querySelectorAll("li")).map((li) => li.getAttribute("aria-current")),
    ).toEqual([null, "step", null, null]);
  });

  it("with `complete`, every step is finished", () => {
    const el = render(3, true);

    expect(states(el)).toEqual(["done", "done", "done", "done"]);
    expect(el.querySelector("[aria-current]")).toBeNull();
    expect(el.querySelectorAll(".pi-check")).toHaveLength(4);
  });
});
