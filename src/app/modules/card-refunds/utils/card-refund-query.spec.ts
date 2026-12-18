import { describe, expect, it } from "vitest";

import { buildFailedCardRefundsParams } from "./card-refund-query";

describe("buildFailedCardRefundsParams", () => {
  it("always sends pageNumber and pageSize", () => {
    const params = buildFailedCardRefundsParams({ pageNumber: 2, pageSize: 20 });

    expect(params.get("pageNumber")).toBe("2");
    expect(params.get("pageSize")).toBe("20");
    expect(params.has("branchId")).toBe(false);
  });

  it("adds branchId only when it is set (every branch otherwise)", () => {
    const withBranch = buildFailedCardRefundsParams({ branchId: 3, pageNumber: 1, pageSize: 20 });
    expect(withBranch.get("branchId")).toBe("3");

    const everyBranch = buildFailedCardRefundsParams({
      branchId: undefined,
      pageNumber: 1,
      pageSize: 20,
    });
    expect(everyBranch.has("branchId")).toBe(false);
  });

  it("sends branchId 0 (falsy, but a valid id)", () => {
    const params = buildFailedCardRefundsParams({ branchId: 0, pageNumber: 1, pageSize: 20 });
    expect(params.get("branchId")).toBe("0");
  });
});
