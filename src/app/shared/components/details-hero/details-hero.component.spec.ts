import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { describe, expect, it } from "vitest";

import { DetailsHeroComponent } from "./details-hero.component";

@Component({
  standalone: true,
  imports: [DetailsHeroComponent],
  template: `
    <app-details-hero title="OD-000482" subtitle="Fri · 7:00 PM" backLink="/main/bookings" backLabel="Back to bookings">
      <i dhLead class="lead">L</i>
      <span dhBadges class="badge">Started</span>
      <button dhActions class="act">End</button>
      <p class="extra">extra</p>
    </app-details-hero>
  `,
})
class Host {}

describe("DetailsHeroComponent", () => {
  const render = () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it("shows the title as the page's h1, with its subtitle", () => {
    const el = render();

    expect(el.querySelector("h1")?.textContent).toBe("OD-000482");
    expect(el.querySelector(".hero__subtitle")?.textContent).toBe("Fri · 7:00 PM");
  });

  it("links back to where the page came from", () => {
    const back = render().querySelector("a.back")!;

    expect(back.getAttribute("href")).toBe("/main/bookings");
    expect(back.textContent).toContain("Back to bookings");
  });

  it("puts each projected piece in its slot", () => {
    const el = render();

    expect(el.querySelector(".hero__lead .lead")).not.toBeNull();
    expect(el.querySelector(".hero__title-row .badge")).not.toBeNull();
    expect(el.querySelector(".hero__actions .act")).not.toBeNull();
    expect(el.querySelector(".hero__text .extra")).not.toBeNull();
  });
});
