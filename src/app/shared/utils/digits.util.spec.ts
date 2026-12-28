import { describe, expect, it } from "vitest";

import { toWesternDigits } from "./digits.util";

describe("toWesternDigits", () => {
  it("turns Arabic and Persian digits into Western ones and keeps the rest", () => {
    expect(toWesternDigits("٠١٠ ۱۲ OD-4 أحمد")).toBe("010 12 OD-4 أحمد");
  });
});
