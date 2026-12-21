import { describe, expect, it } from "vitest";

import { ReviewTab } from "../model/review.model";
import {
  REVIEW_TABS,
  asUtcIso,
  isLowRating,
  readReviewsSummary,
  reviewTabValue,
} from "./review-tabs.util";

describe("review tabs", () => {
  it("has All, Visible, Hidden and Reported in that order, mapped to the contract's values", () => {
    expect(REVIEW_TABS).toEqual(["all", "visible", "hidden", "reported"]);
    expect(REVIEW_TABS.map(reviewTabValue)).toEqual([
      ReviewTab.All,
      ReviewTab.Visible,
      ReviewTab.Hidden,
      ReviewTab.Reported,
    ]);
  });

  it("reads the counts from meta.additionalData; anything else is 0", () => {
    const meta = (additionalData: Record<string, unknown> | null) => ({ additionalData }) as never;

    expect(
      readReviewsSummary(meta({ allCount: 2, visibleCount: 1, hiddenCount: 1, reportedCount: 1 })),
    ).toEqual({
      allCount: 2,
      visibleCount: 1,
      hiddenCount: 1,
      reportedCount: 1,
    });
    expect(readReviewsSummary(meta({ allCount: "x" }))).toEqual({
      allCount: 0,
      visibleCount: 0,
      hiddenCount: 0,
      reportedCount: 0,
    });
    expect(readReviewsSummary(null).allCount).toBe(0);
  });

  it("reads a time without a zone as UTC, and leaves one with a zone alone", () => {
    expect(asUtcIso("2026-12-20T16:40:00")).toBe("2026-12-20T16:40:00Z");
    expect(asUtcIso("2026-12-20T16:40:00.000Z")).toBe("2026-12-20T16:40:00.000Z");
    expect(asUtcIso("2026-12-20T16:40:00+02:00")).toBe("2026-12-20T16:40:00+02:00");
  });

  it("calls a review low when the barber or the branch got 2 stars or fewer", () => {
    expect(isLowRating(5, 5)).toBe(false);
    expect(isLowRating(3, 3)).toBe(false);
    expect(isLowRating(2, 5)).toBe(true);
    expect(isLowRating(5, 1)).toBe(true);
  });
});
