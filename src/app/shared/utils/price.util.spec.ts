import { formatDuration } from "./price.util";

describe("formatDuration", () => {
  const units = { h: "h", min: "min" };

  it("writes minutes, hours, or both", () => {
    expect(formatDuration(30, units, "en")).toBe("30 min");
    expect(formatDuration(60, units, "en")).toBe("1 h");
    expect(formatDuration(90, units, "en")).toBe("1 h 30 min");
  });

  it("uses Arabic digits in Arabic", () => {
    expect(formatDuration(90, { h: "س", min: "د" }, "ar")).toBe("١ س ٣٠ د");
  });
});
