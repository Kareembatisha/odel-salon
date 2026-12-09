import { describe, expect, it } from "vitest";

import { salonTime } from "./overview-time.util";

describe("salonTime", () => {
  it("reads the digits as the salon's wall-clock time", () => {
    expect(salonTime("2026-10-18T19:20:00", "en")).toBe("7:20 PM");
    expect(salonTime("2026-10-18T09:05:00", "en")).toBe("9:05 AM");
    expect(salonTime("2026-10-18T00:00:00", "en")).toBe("12:00 AM");
  });

  it("does not move the time by the browser's offset", () => {
    // Whatever zone the test runs in, 23:30 stays 11:30 PM and does not roll into another day.
    expect(salonTime("2026-10-18T23:30:00", "en")).toBe("11:30 PM");
  });

  it("uses the language's digits", () => {
    expect(salonTime("2026-10-18T19:20:00", "ar")).toContain("٧:٢٠");
  });

  it("gives an empty text for a missing or unreadable value", () => {
    expect(salonTime(null, "en")).toBe("");
    expect(salonTime("soon", "en")).toBe("");
  });
});
