import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { describe, expect, it } from "vitest";

import { FloatLabelInput, InputType } from "./float-label-input";

describe("FloatLabelInput — digits typed on an Arabic keyboard", () => {
  const typeInto = (type: InputType, typed: string): { emitted: string; shown: string } => {
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const fixture = TestBed.createComponent(FloatLabelInput);
    fixture.componentRef.setInput("label", "L");
    fixture.componentRef.setInput("type", type);
    let emitted = "";
    fixture.componentInstance.registerOnChange((v) => (emitted = v));
    fixture.detectChanges();
    const field = (fixture.nativeElement as HTMLElement).querySelector("input")!;
    field.value = typed;
    field.dispatchEvent(new Event("input"));
    return { emitted, shown: field.value };
  };

  it("reads a number, decimal mark included", () => {
    expect(typeInto("number", "١٥٠٫٥")).toEqual({ emitted: "150.5", shown: "150.5" });
  });

  it("reads a phone number", () => {
    expect(typeInto("tel", "٠١٠٠١٢٣").emitted).toBe("0100123");
  });

  it("leaves a name as typed", () => {
    expect(typeInto("text", "فرع ٢").emitted).toBe("فرع ٢");
  });
});
