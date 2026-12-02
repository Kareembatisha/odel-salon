import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it } from "vitest";

import { SegmentOption, SegmentedComponent } from "./segmented.component";

@Component({
  standalone: true,
  imports: [SegmentedComponent],
  template: `<app-segmented [options]="options" [value]="value()" [disabled]="disabled()" ariaLabel="Window" (changed)="picked.push($event)" />`,
})
class Host {
  options: SegmentOption[] = [
    { value: 1, label: "1 day" },
    { value: 7, label: "7 days", disabled: true, title: "Coming soon" },
    { value: 14, label: "14 days" },
    { value: 30, label: "30 days" },
  ];
  value = signal<number>(1);
  disabled = signal(false);
  picked: Array<string | number> = [];
}

async function mount() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const radios = () => Array.from(el.querySelectorAll<HTMLButtonElement>("[role=radio]"));
  const key = (from: HTMLElement, k: string) => {
    from.focus();
    from.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };
  return { fixture, host: fixture.componentInstance, el, radios, key };
}

const setDirection = (dir: "ltr" | "rtl") => document.documentElement.setAttribute("dir", dir);

describe("SegmentedComponent", () => {
  // The arrows follow the page direction, which an earlier spec may have left on "rtl".
  beforeEach(() => setDirection("ltr"));

  it("is a named radio group, with the current option checked and the only tab stop", async () => {
    const { el, radios } = await mount();

    expect(el.querySelector("[role=radiogroup]")?.getAttribute("aria-label")).toBe("Window");
    expect(radios().map((r) => r.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
    expect(radios().map((r) => r.getAttribute("tabindex"))).toEqual(["0", "-1", "-1", "-1"]);
  });

  it("asks for a change on click, and never changes the value itself", async () => {
    const { host, fixture, radios } = await mount();

    radios()[2].click();
    fixture.detectChanges();

    expect(host.picked).toEqual([14]);
    expect(radios()[0].getAttribute("aria-checked")).toBe("true");
  });

  it("says nothing when the current option is clicked again", async () => {
    const { host, radios } = await mount();

    radios()[0].click();

    expect(host.picked).toEqual([]);
  });

  it("cannot pick a disabled option, and explains why in its tooltip", async () => {
    const { host, radios } = await mount();

    radios()[1].click();

    expect(host.picked).toEqual([]);
    expect(radios()[1].getAttribute("aria-disabled")).toBe("true");
    expect(radios()[1].getAttribute("title")).toBe("Coming soon");
    expect(radios()[0].getAttribute("aria-disabled")).toBeNull();
  });

  it("can be turned off as a whole", async () => {
    const { host, fixture, radios } = await mount();
    host.disabled.set(true);
    fixture.detectChanges();

    radios()[2].click();

    expect(host.picked).toEqual([]);
    expect(radios().every((r) => r.getAttribute("aria-disabled") === "true")).toBe(true);
  });

  describe("keyboard", () => {
    it("the arrows move to the next option that can be picked, skipping disabled ones, and select it", async () => {
      const { host, radios, key } = await mount();

      key(radios()[0], "ArrowRight");

      expect(host.picked).toEqual([14]);
      expect(document.activeElement).toBe(radios()[2]);
    });

    it("flips the arrows in a right-to-left page (ArrowLeft goes to the next option)", async () => {
      setDirection("rtl");
      const { host, radios, key } = await mount();

      key(radios()[0], "ArrowLeft");

      expect(host.picked).toEqual([14]);
      setDirection("ltr");
    });

    it("wraps round at the ends", async () => {
      const { host, radios, key } = await mount();

      key(radios()[0], "ArrowLeft");

      expect(host.picked).toEqual([30]);
    });

    it("Home and End jump to the first and last option that can be picked", async () => {
      const { host, radios, key } = await mount();
      host.value.set(14);

      key(radios()[2], "End");
      key(radios()[3], "Home");

      expect(host.picked).toEqual([30, 1]);
    });

    it("ignores other keys and does nothing when turned off", async () => {
      const { host, fixture, radios, key } = await mount();

      key(radios()[0], "a");
      host.disabled.set(true);
      fixture.detectChanges();
      key(radios()[0], "ArrowRight");

      expect(host.picked).toEqual([]);
    });
  });
});
