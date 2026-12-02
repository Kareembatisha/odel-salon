import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { SettingsToggleComponent } from "./settings-toggle";

@Component({
  standalone: true,
  imports: [SettingsToggleComponent],
  template: `<app-settings-toggle
    title="InstaPay"
    [hint]="hint()"
    [checked]="on()"
    [disabled]="disabled()"
    [divided]="divided()"
    (toggled)="toggles.push($event)"
  />`,
})
class Host {
  hint = signal("Customers transfer to the branch’s InstaPay address");
  on = signal(true);
  disabled = signal(false);
  divided = signal(true);
  toggles: boolean[] = [];
}

function mount() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    host: fixture.componentInstance,
    el,
    sw: () => el.querySelector<HTMLButtonElement>("[role=switch]")!,
  };
}

describe("SettingsToggle", () => {
  it("shows the title, what it does, and a switch named after the title", () => {
    const { el, sw } = mount();

    expect(el.querySelector(".toggle__title")?.textContent).toBe("InstaPay");
    expect(el.querySelector(".toggle__hint")?.textContent).toContain("InstaPay address");
    expect(sw().getAttribute("aria-label")).toBe("InstaPay");
    expect(sw().getAttribute("aria-checked")).toBe("true");
  });

  it("asks for the opposite on click and leaves the state to its owner", () => {
    const { fixture, host, sw } = mount();

    sw().click();
    fixture.detectChanges();

    expect(host.toggles).toEqual([false]);
    expect(sw().getAttribute("aria-checked")).toBe("true");
  });

  it("does nothing when disabled", () => {
    const { fixture, host, sw } = mount();
    host.disabled.set(true);
    fixture.detectChanges();

    sw().click();

    expect(host.toggles).toEqual([]);
  });

  it("leaves the hint out when there is none, and the line under the row is optional", () => {
    const { fixture, host, el } = mount();
    expect(el.querySelector(".toggle--divided")).not.toBeNull();

    host.hint.set("");
    host.divided.set(false);
    fixture.detectChanges();

    expect(el.querySelector(".toggle__hint")).toBeNull();
    expect(el.querySelector(".toggle--divided")).toBeNull();
  });
});
