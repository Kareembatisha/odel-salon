import { describe, expect, it } from "vitest";

import { ReviewTab } from "../model/review.model";
import { buildReviewsParams } from "./review-query";

describe("buildReviewsParams", () => {
  it("always sends the tab (All = 0 is a real value) and the page", () => {
    const p = buildReviewsParams({ tab: ReviewTab.All, pageNumber: 1, pageSize: 10 });

    expect(p.keys().sort()).toEqual(["pageNumber", "pageSize", "tab"]);
    expect(p.get("tab")).toBe("0");
  });

  it("sends each filter only when it is set", () => {
    const p = buildReviewsParams({
      tab: ReviewTab.Hidden,
      branchId: 1,
      barberId: 4,
      stars: 5,
      lowRatingOnly: true,
      search: "tamer",
      pageNumber: 2,
      pageSize: 10,
    });

    expect(p.get("tab")).toBe("2");
    expect(p.get("branchId")).toBe("1");
    expect(p.get("barberId")).toBe("4");
    expect(p.get("stars")).toBe("5");
    expect(p.get("lowRatingOnly")).toBe("true");
    expect(p.get("search")).toBe("tamer");
  });

  it("sends no lowRatingOnly when it is off, and no search when it is empty", () => {
    const p = buildReviewsParams({
      tab: ReviewTab.Visible,
      lowRatingOnly: false,
      search: "",
      pageNumber: 1,
      pageSize: 10,
    });

    expect(p.has("lowRatingOnly")).toBe(false);
    expect(p.has("search")).toBe(false);
  });
});
