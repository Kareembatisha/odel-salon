import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { beforeEach, describe, expect, it } from "vitest";

import { AppButtonComponent } from "./app-button.component";

describe("AppButtonComponent as a link", () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  const render = (inputs: Record<string, unknown>) => {
    const fixture = TestBed.createComponent(AppButtonComponent);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it("is a real button by default", () => {
    const el = render({});

    expect(el.querySelector("button")).not.toBeNull();
    expect(el.querySelector("a")).toBeNull();
  });

  it("with `href` it is an anchor styled like the button", () => {
    const a = render({ href: "tel:+201001234567", variant: "primary" }).querySelector("a")!;

    expect(a.getAttribute("href")).toBe("tel:+201001234567");
    expect(a.classList.contains("btn--primary")).toBe(true);
  });

  it("with `link` it is a router link, with its query parameters", () => {
    const a = render({ link: ["/main/bookings"], queryParams: { customerId: 12 } }).querySelector(
      "a",
    )!;

    expect(a.getAttribute("href")).toBe("/main/bookings?customerId=12");
  });

  it("a button that opens a menu announces it", () => {
    const b = render({ ariaHasPopup: "menu", ariaExpanded: true }).querySelector("button")!;

    expect(b.getAttribute("aria-haspopup")).toBe("menu");
    expect(b.getAttribute("aria-expanded")).toBe("true");
  });
});
