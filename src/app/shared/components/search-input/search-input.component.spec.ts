import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { SearchInputComponent } from "./search-input.component";

describe("SearchInputComponent", () => {
  const setup = () => {
    const fixture = TestBed.createComponent(SearchInputComponent);
    const emitted: string[] = [];
    fixture.componentInstance.search.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector("input")!;
    const type = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event("input"));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      fixture.detectChanges();
    };
    return { fixture, emitted, input, type };
  };

  it("searches Arabic digits as Western ones, and leaves the box as typed", () => {
    const { fixture, emitted, input, type } = setup();

    type("١١٤٤");
    expect(emitted).toEqual(["1144"]);
    fixture.componentRef.setInput("term", "1144");
    fixture.detectChanges();
    expect(input.value).toBe("١١٤٤");
  });

  it("empties when the list's term is cleared", () => {
    const { fixture, input, type } = setup();

    type("abc");
    fixture.componentRef.setInput("term", "abc");
    fixture.detectChanges();
    fixture.componentRef.setInput("term", "");
    fixture.detectChanges();

    expect(input.value).toBe("");
  });
});
