import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { DetailsSectionComponent } from "./details-section.component";

@Component({
  standalone: true,
  imports: [DetailsSectionComponent],
  template: `
    <app-details-section title="Services"><a dsAction class="act">All</a><p class="body">content</p></app-details-section>
    <app-details-section title="Customer"></app-details-section>
  `,
})
class Host {}

describe("DetailsSectionComponent", () => {
  it("is a card named by its own title, with the action on the title row", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const first = el.querySelector("section")!;

    expect(first.querySelector("h2")?.textContent).toBe("Services");
    expect(first.getAttribute("aria-labelledby")).toBe(first.querySelector("h2")!.id);
    expect(first.querySelector(".section__head .act")).not.toBeNull();
    expect(first.querySelector(".body")?.textContent).toBe("content");
  });

  it("gives every section its own id", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const ids = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll("h2")).map(
      (h) => h.id,
    );

    expect(new Set(ids).size).toBe(2);
  });
});
