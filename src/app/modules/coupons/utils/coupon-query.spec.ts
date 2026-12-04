import { describe, expect, it } from "vitest";

import { CouponStatus } from "../model/coupon.model";
import { buildCouponsParams } from "./coupon-query";

describe("buildCouponsParams", () => {
  it("sends the page, and nothing else for a plain query", () => {
    const p = buildCouponsParams({ pageNumber: 2, pageSize: 10 });

    expect(p.keys().sort()).toEqual(["pageNumber", "pageSize"]);
    expect(p.get("pageNumber")).toBe("2");
  });

  it("repeats the statuses key, and keeps Active (0)", () => {
    const p = buildCouponsParams({
      pageNumber: 1,
      pageSize: 10,
      statuses: [CouponStatus.Active, CouponStatus.Stopped],
    });

    expect(p.getAll("statuses")).toEqual(["0", "4"]);
  });

  it("sends no statuses key for an empty list, and a branch / search only when set", () => {
    expect(buildCouponsParams({ pageNumber: 1, pageSize: 10, statuses: [] }).has("statuses")).toBe(
      false,
    );

    const p = buildCouponsParams({ pageNumber: 1, pageSize: 10, search: "sum", branchId: 3 });
    expect(p.get("search")).toBe("sum");
    expect(p.get("branchId")).toBe("3");
  });
});
