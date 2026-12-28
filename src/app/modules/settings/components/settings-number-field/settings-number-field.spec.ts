import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { describe, expect, it } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";

import { SettingsNumberFieldComponent } from "./settings-number-field";
import { SettingsFormError } from "../../model/settings-view.model";

@Component({
  standalone: true,
  imports: [SettingsNumberFieldComponent],
  template: `<app-settings-number-field
    label="SETTINGS.BOOKING.SLOT"
    suffix="min"
    [hint]="hint()"
    [value]="value()"
    [error]="error()"
    [disabled]="disabled()"
    (valueChange)="emitted.push($event)"
  />`,
})
class Host {
  value = signal(30);
  hint = signal("");
  error = signal<SettingsFormError | undefined>(undefined);
  disabled = signal(false);
  emitted: number[] = [];
}

async function mount() {
  TestBed.configureTestingModule({ imports: [Host, TranslateModule.forRoot()] });
  const t = TestBed.inject(TranslateService);
  t.setTranslation("en", en);
  t.setTranslation("ar", ar);
  t.use("en");
  const fixture = TestBed.createComponent(Host);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  const input = () => el.querySelector<HTMLInputElement>("input")!;
  const type = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event("input"));
    await settle();
  };
  return { host: fixture.componentInstance, el, input, type, settle, translate: t };
}

describe("SettingsNumberField", () => {
  it("shows the number, the translated label and the unit", async () => {
    const { el, input } = await mount();

    expect(input().getAttribute("inputmode")).toBe("decimal");
    expect(input().value).toBe("30");
    expect(el.querySelector(".fli__label")?.textContent).toBe("Time slots every");
    expect(el.querySelector(".fli__suffix")?.textContent).toBe("min");
  });

  it("emits numbers, not text", async () => {
    const { host, type } = await mount();

    await type("45");
    await type("7.5");

    expect(host.emitted).toEqual([45, 7.5]);
  });

  it("emits NaN for an emptied box (the page's check reports it) and keeps it empty", async () => {
    const { host, input, type } = await mount();

    await type("");

    expect(host.emitted).toEqual([NaN]);
    host.value.set(NaN);
    expect(input().value).toBe("");
  });

  it("follows an outside change (Discard, a re-read after saving)", async () => {
    const { host, input, settle } = await mount();

    host.value.set(60);
    await settle();

    expect(input().value).toBe("60");
  });

  it("does not rewrite what the user typed when it means the same number", async () => {
    const { host, input, type, settle } = await mount();

    await type("04");
    host.value.set(4); // the page stored 4 for "04"
    await settle();

    expect(input().value).toBe("04");
  });

  it("shows the hint, and the problem instead of it", async () => {
    const { host, el, settle } = await mount();
    host.hint.set("Shown times: 7:00, 7:30, 8:00…");
    await settle();
    expect(el.querySelector(".fli__message")?.textContent?.trim()).toBe(
      "Shown times: 7:00, 7:30, 8:00…",
    );

    host.error.set({ key: "RANGE", params: { min: 5, max: 120 } });
    await settle();
    expect(el.querySelector(".fli__message")?.textContent?.trim()).toBe(
      "Enter a whole number from 5 to 120",
    );
    expect(el.querySelector(".fli--error")).not.toBeNull();
  });

  it("shows a problem the server wrote as it came", async () => {
    const { host, el, settle } = await mount();

    host.error.set({ text: "Slots must be offered every 15 minutes" });
    await settle();

    expect(el.querySelector(".fli__message")?.textContent?.trim()).toBe(
      "Slots must be offered every 15 minutes",
    );
  });

  it("can be turned off", async () => {
    const { host, input, settle } = await mount();

    host.disabled.set(true);
    await settle();

    expect(input().disabled).toBe(true);
  });
});
