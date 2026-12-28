import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { describe, expect, it } from "vitest";

import { DrawerComponent } from "./drawer.component";

describe("DrawerComponent — unsaved values", () => {
  const setup = (dirty: boolean) => {
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const fixture = TestBed.createComponent(DrawerComponent);
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.componentRef.setInput("open", true);
    fixture.componentRef.setInput("title", "T");
    fixture.componentRef.setInput("isDirty", () => dirty);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const press = (selector: string, index = 0) => {
      el.querySelectorAll<HTMLElement>(selector)[index].click();
      fixture.detectChanges();
    };
    return { el, press, closed: () => closed };
  };

  it("closes at once when nothing was typed", () => {
    const { press, closed } = setup(false);
    press(".dr__close");
    expect(closed()).toBe(1);
  });

  it("asks before the backdrop throws typed values away, and can keep editing", () => {
    const { el, press, closed } = setup(true);

    press(".dr__backdrop");
    expect(closed()).toBe(0);
    press(".dialog__actions button", 0);
    expect(el.querySelector(".dialog")).toBeNull();

    press(".dr__close");
    press(".dialog__actions button", 1);
    expect(closed()).toBe(1);
  });
});
