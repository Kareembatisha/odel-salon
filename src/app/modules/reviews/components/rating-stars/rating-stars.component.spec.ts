import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { RatingStarsComponent } from "./rating-stars.component";

function render(value: number, label = "") {
  const fixture = TestBed.createComponent(RatingStarsComponent);
  fixture.componentRef.setInput("value", value);
  fixture.componentRef.setInput("label", label);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    filled: el.querySelectorAll(".stars__on").length,
    empty: el.querySelectorAll(".stars__off").length,
    root: el.querySelector(".stars")!,
  };
}

describe("RatingStarsComponent", () => {
  it("fills as many of the five stars as the rating", () => {
    expect(render(4)).toMatchObject({ filled: 4, empty: 1 });
    expect(render(5)).toMatchObject({ filled: 5, empty: 0 });
    expect(render(1)).toMatchObject({ filled: 1, empty: 4 });
  });

  it("clamps out-of-range values and rounds fractions", () => {
    expect(render(0)).toMatchObject({ filled: 0, empty: 5 });
    expect(render(9)).toMatchObject({ filled: 5, empty: 0 });
    expect(render(-2)).toMatchObject({ filled: 0, empty: 5 });
    expect(render(3.6)).toMatchObject({ filled: 4, empty: 1 });
  });

  it("is one image named by its label for assistive technology", () => {
    const { root } = render(4, "4 out of 5 stars");

    expect(root.getAttribute("role")).toBe("img");
    expect(root.getAttribute("aria-label")).toBe("4 out of 5 stars");
  });
});
