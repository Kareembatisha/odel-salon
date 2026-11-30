import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { KeyFact, KeyFactsComponent } from "./key-facts.component";

describe("KeyFactsComponent", () => {
  const render = (items: KeyFact[], label = "") => {
    const fixture = TestBed.createComponent(KeyFactsComponent);
    fixture.componentRef.setInput("items", items);
    fixture.componentRef.setInput("label", label);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it("is a description list: each label with its value", () => {
    const el = render([
      { label: "Total", value: "EGP 340" },
      { label: "Duration", value: "50 min" },
    ]);

    expect(el.querySelector("dl")).not.toBeNull();
    expect(Array.from(el.querySelectorAll("dt")).map((d) => d.textContent)).toEqual([
      "Total",
      "Duration",
    ]);
    expect(Array.from(el.querySelectorAll("dd")).map((d) => d.textContent)).toEqual([
      "EGP 340",
      "50 min",
    ]);
  });

  it("makes the strong figure larger and the danger tone red, and shows a hint under a value", () => {
    const el = render([
      { label: "Total", value: "EGP 340", strong: true },
      { label: "Missed", value: "2", tone: "danger", hint: "Last: Sep 3" },
    ]);

    expect(el.querySelector(".facts__value--strong")?.textContent).toBe("EGP 340");
    expect(el.querySelectorAll(".facts__item--danger")).toHaveLength(1);
    expect(el.querySelector(".facts__hint")?.textContent?.trim()).toBe("Last: Sep 3");
  });

  it("names the strip for a screen reader when given a label", () => {
    expect(
      render([{ label: "A", value: "1" }], "Booking summary")
        .querySelector("dl")
        ?.getAttribute("aria-label"),
    ).toBe("Booking summary");
    expect(
      render([{ label: "A", value: "1" }])
        .querySelector("dl")
        ?.hasAttribute("aria-label"),
    ).toBe(false);
  });
});
