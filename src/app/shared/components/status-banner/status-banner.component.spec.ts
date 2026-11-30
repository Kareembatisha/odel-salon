import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { StatusBannerComponent } from "./status-banner.component";

@Component({
  standalone: true,
  imports: [StatusBannerComponent],
  template: `<app-status-banner tone="danger" icon="pi pi-times-circle" title="Cancelled by the branch"><p class="body">Barber sick</p></app-status-banner>`,
})
class Host {}

describe("StatusBannerComponent", () => {
  it("shows the title and the projected body, named for a screen reader", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector(".banner__title")?.textContent).toBe("Cancelled by the branch");
    expect(el.querySelector(".banner__content .body")?.textContent).toBe("Barber sick");
    expect(el.querySelector("section")?.getAttribute("aria-label")).toBe("Cancelled by the branch");
  });

  it("takes its colour from the tone and its icon from the input", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector(".banner--danger")).not.toBeNull();
    expect(el.querySelector(".banner__icon")?.className).toContain("pi-times-circle");
  });
});
