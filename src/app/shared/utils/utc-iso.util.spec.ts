import { asUtcIso } from "./utc-iso.util";

describe("asUtcIso", () => {
  it("adds Z to a time that has no zone", () => {
    expect(asUtcIso("2026-12-19T13:00:40")).toBe("2026-12-19T13:00:40Z");
  });

  it("keeps a time that already says its zone", () => {
    expect(asUtcIso("2026-12-19T13:00:40.000Z")).toBe("2026-12-19T13:00:40.000Z");
    expect(asUtcIso("2026-12-19T15:00:40+02:00")).toBe("2026-12-19T15:00:40+02:00");
  });

  it("leaves a date without a time alone", () => {
    expect(asUtcIso("2026-12-19")).toBe("2026-12-19");
  });
});
