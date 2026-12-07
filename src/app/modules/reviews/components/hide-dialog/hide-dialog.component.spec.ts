import { ComponentFixture, TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it } from "vitest";

import { HideDialogComponent } from "./hide-dialog.component";

describe("HideDialogComponent", () => {
  let fixture: ComponentFixture<HideDialogComponent>;
  let confirmed: string[];
  let cancelled: number;

  const el = () => fixture.nativeElement as HTMLElement;
  const textarea = () => el().querySelector<HTMLTextAreaElement>("textarea")!;
  const buttons = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>(".dialog__actions button"));
  const type = (value: string) => {
    textarea().value = value;
    textarea().dispatchEvent(new Event("input"));
    fixture.detectChanges();
  };

  function open(inputs: Record<string, unknown> = {}) {
    fixture.componentRef.setInput("isOpen", true);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  }

  beforeEach(() => {
    confirmed = [];
    cancelled = 0;
    fixture = TestBed.createComponent(HideDialogComponent);
    fixture.componentInstance.confirm.subscribe((n) => confirmed.push(n));
    fixture.componentInstance.cancel.subscribe(() => cancelled++);
    fixture.componentRef.setInput("title", "Hide this review?");
    fixture.componentRef.setInput("confirmLabel", "Hide");
    fixture.componentRef.setInput("cancelLabel", "Cancel");
  });

  it("renders nothing while closed", () => {
    fixture.detectChanges();

    expect(el().querySelector(".dialog")).toBeNull();
  });

  it("emits the trimmed note", () => {
    open();
    type("  Offensive language ");

    buttons()[1].click();

    expect(confirmed).toEqual(["Offensive language"]);
  });

  it("lets the note stay empty — it is optional", () => {
    open();

    buttons()[1].click();

    expect(confirmed).toEqual([""]);
  });

  it("stops the text box at the maximum and shows a live counter", () => {
    open({ maxLength: 500 });
    type("abc");

    expect(textarea().getAttribute("maxlength")).toBe("500");
    expect(el().querySelector(".dialog__counter")?.textContent?.trim()).toBe("3/500");
  });

  it("starts empty every time it opens", () => {
    open();
    type("first note");

    fixture.componentRef.setInput("isOpen", false);
    fixture.detectChanges();
    open();

    expect(textarea().value).toBe("");
  });

  it("cancels from the Cancel button and the backdrop, but not from a click inside", () => {
    open();

    buttons()[0].click();
    el().querySelector<HTMLElement>(".backdrop")!.click();
    el().querySelector<HTMLElement>(".dialog")!.click();

    expect(cancelled).toBe(2);
  });

  it("ignores a second submit while busy", () => {
    open({ busy: true });

    buttons()[1].click();

    expect(confirmed).toEqual([]);
  });
});
