import { describe, expect, it } from "vitest";
import { easeOutExpo, parseNumeric, renderNumeric } from "./count-up.util";

const at = (text: string, value: number) => {
  const t = parseNumeric(text);
  if (!t) throw new Error("not numeric: " + text);
  return renderNumeric(t, value);
};

describe("count-up util", () => {
  it("renders the final value back unchanged", () => {
    for (const text of [
      "12",
      "1,250",
      "EGP 12,450.50",
      "92%",
      "4.8",
      "٣٬٢٥٠",
      "١٢٫٥٪",
      "+1,234,567 ج.م",
    ]) {
      const t = parseNumeric(text)!;
      expect(renderNumeric(t, t.value), text).toBe(text);
    }
  });

  it("keeps separators in place while counting", () => {
    expect(at("1,250", 7)).toBe("7");
    expect(at("1,250", 1234)).toBe("1,234");
    expect(at("EGP 12,450.50", 5)).toBe("EGP 0.05");
    expect(at("EGP 12,450.50", 150000)).toBe("EGP 1,500.00");
  });

  it("keeps the digit script and the surrounding text", () => {
    expect(at("٣٬٢٥٠ ج.م", 1500)).toBe("١٬٥٠٠ ج.م");
    expect(at("4.8", 0)).toBe("0.0");
  });

  it("only counts text with exactly one number", () => {
    expect(parseNumeric("09:30")).toBeNull();
    expect(parseNumeric("5 / 8")).toBeNull();
    expect(parseNumeric("—")).toBeNull();
    expect(parseNumeric("")).toBeNull();
  });

  it("eases from 0 to 1", () => {
    expect(easeOutExpo(0)).toBe(0);
    expect(easeOutExpo(1)).toBe(1);
    expect(easeOutExpo(0.5)).toBeGreaterThan(0.9);
  });
});
