import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it } from "vitest";

import { ActionMenuComponent, ActionMenuItem } from "./action-menu.component";

@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  template: `<app-action-menu
    label="More actions"
    [items]="items()"
    [disabled]="disabled()"
    [iconOnly]="iconOnly()"
    (selected)="chosen.push($event)"
  />`,
})
class Host {
  items = signal<ActionMenuItem[]>([
    { id: "noShow", label: "Mark as missed", icon: "pi pi-user-minus" },
    { id: "reassign", label: "Change barber", icon: "pi pi-user-edit", disabled: true },
    { id: "assign", label: "Assign chair" },
    { id: "cancel", label: "Cancel booking", danger: true, separatorBefore: true },
  ]);
  disabled = signal(false);
  iconOnly = signal(false);
  chosen: string[] = [];
}

describe("ActionMenuComponent", () => {
  let fixture: ComponentFixture<Host>;
  const el = () => fixture.nativeElement as HTMLElement;
  const trigger = () => el().querySelector<HTMLButtonElement>("app-button button")!;
  const entries = () => Array.from(el().querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
  const labels = () => entries().map((e) => e.textContent?.trim());
  const key = (target: Element, name: string) => {
    const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };
  const open = async () => {
    trigger().click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it("is a menu button: closed at first, announcing a menu popup", () => {
    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(el().querySelector('[role="menu"]')).toBeNull();
    expect(trigger().textContent).toContain("More actions");
  });

  it("opens on click, lists the entries and focuses the first one", async () => {
    await open();

    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(labels()).toEqual(["Mark as missed", "Change barber", "Assign chair", "Cancel booking"]);
    expect(el().querySelector('[role="menu"]')?.getAttribute("aria-label")).toBe("More actions");
    expect(document.activeElement).toBe(entries()[0]);
  });

  it("styles the destructive entry apart: red, with a divider", async () => {
    await open();
    const cancel = entries()[3];

    expect(cancel.classList.contains("menu__item--danger")).toBe(true);
    expect(cancel.classList.contains("menu__item--separated")).toBe(true);
  });

  it("emits the id of the chosen entry and closes", async () => {
    await open();

    entries()[0].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.chosen).toEqual(["noShow"]);
    expect(el().querySelector('[role="menu"]')).toBeNull();
  });

  it("can't choose a disabled entry, and arrow keys skip it", async () => {
    await open();

    key(entries()[0], "ArrowDown"); // from the first, over the disabled one, to "Assign chair"
    expect(document.activeElement?.textContent?.trim()).toBe("Assign chair");
    expect(entries()[1].disabled).toBe(true);
  });

  it("moves with the arrows (wrapping), Home and End", async () => {
    await open();
    const first = entries()[0];

    key(first, "ArrowUp"); // wraps to the last
    expect(document.activeElement?.textContent?.trim()).toBe("Cancel booking");
    key(document.activeElement!, "ArrowDown"); // wraps to the first
    expect(document.activeElement).toBe(first);
    key(first, "End");
    expect(document.activeElement?.textContent?.trim()).toBe("Cancel booking");
    key(document.activeElement!, "Home");
    expect(document.activeElement).toBe(first);
  });

  it("closes with Escape and gives the focus back to the trigger", async () => {
    await open();

    key(entries()[0], "Escape");

    expect(el().querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("closes with Tab", async () => {
    await open();

    key(entries()[0], "Tab");

    expect(el().querySelector('[role="menu"]')).toBeNull();
  });

  it("closes on a click outside, but not on a click inside", async () => {
    await open();

    el()
      .querySelector('[role="menu"]')!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    fixture.detectChanges();
    expect(el().querySelector('[role="menu"]')).not.toBeNull();

    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    fixture.detectChanges();
    expect(el().querySelector('[role="menu"]')).toBeNull();
  });

  it("opens from the keyboard: Arrow Down on the first entry, Arrow Up on the last", async () => {
    key(trigger(), "ArrowDown");
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(entries()[0]);

    key(entries()[0], "Escape");
    key(trigger(), "ArrowUp");
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement?.textContent?.trim()).toBe("Cancel booking");
  });

  it("a second click on the trigger closes it", async () => {
    await open();

    trigger().click();
    fixture.detectChanges();

    expect(el().querySelector('[role="menu"]')).toBeNull();
  });

  it("does not open while disabled", () => {
    fixture.componentInstance.disabled.set(true);
    fixture.detectChanges();

    key(trigger(), "ArrowDown");

    expect(el().querySelector('[role="menu"]')).toBeNull();
  });

  it("as an icon button it keeps its name, opens, and gets the focus back", async () => {
    fixture.componentInstance.iconOnly.set(true);
    fixture.detectChanges();
    const button = el().querySelector<HTMLButtonElement>(".menu__trigger")!;
    expect(button.getAttribute("aria-label")).toBe("More actions");

    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(button.getAttribute("aria-expanded")).toBe("true");

    key(entries()[0], "Escape");
    expect(document.activeElement).toBe(button);
  });

  it("renders nothing without entries", () => {
    fixture.componentInstance.items.set([]);
    fixture.detectChanges();

    expect(el().querySelector("app-button")).toBeNull();
  });
});
