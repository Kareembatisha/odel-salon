import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { InfoItem, InfoListComponent } from "./info-list.component";

describe("InfoListComponent", () => {
  const render = (items: InfoItem[]) => {
    const fixture = TestBed.createComponent(InfoListComponent);
    fixture.componentRef.setInput("items", items);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it("lists each label with its value", () => {
    const el = render([
      { label: "Branch", value: "Nasr City" },
      { label: "Chair", value: "VIP 1" },
    ]);

    expect(
      Array.from(el.querySelectorAll(".info__row")).map((r) =>
        r.textContent?.replace(/\s+/g, " ").trim(),
      ),
    ).toEqual(["Branch Nasr City", "Chair VIP 1"]);
  });

  it("makes a value a link when it has an href, kept left-to-right when asked", () => {
    const el = render([
      { label: "Phone", value: "+201001234567", href: "tel:+201001234567", ltr: true },
    ]);
    const a = el.querySelector("a")!;

    expect(a.getAttribute("href")).toBe("tel:+201001234567");
    expect(a.getAttribute("dir")).toBe("ltr");
  });

  it("shows an icon before the label when given one", () => {
    const el = render([{ label: "Email", value: "a@b.c", icon: "pi pi-envelope" }]);

    expect(el.querySelector("dt i")?.className).toContain("pi-envelope");
  });
});
