import { PaginationMeta } from "@shared/model/api_response.model";
import { ReviewTab, ReviewsSummary } from "../model/review.model";

/** The list tabs, in order. */
export type ReviewTabKey = "all" | "visible" | "hidden";

export const REVIEW_TABS: readonly ReviewTabKey[] = ["all", "visible", "hidden"];

const TAB_VALUES: Record<ReviewTabKey, ReviewTab> = {
  all: ReviewTab.All,
  visible: ReviewTab.Visible,
  hidden: ReviewTab.Hidden,
};

export function reviewTabValue(tab: ReviewTabKey): ReviewTab {
  return TAB_VALUES[tab];
}

/** Which count of the summary a tab shows. */
export const TAB_COUNT_KEY: Record<ReviewTabKey, keyof ReviewsSummary> = {
  all: "allCount",
  visible: "visibleCount",
  hidden: "hiddenCount",
};

export const EMPTY_REVIEWS_SUMMARY: ReviewsSummary = {
  allCount: 0,
  visibleCount: 0,
  hiddenCount: 0,
};

/**
 * Reads the tab counts from `GET /reviews` → `meta.additionalData`. Anything missing or not a
 * finite number becomes 0.
 */
export function readReviewsSummary(meta: PaginationMeta | null | undefined): ReviewsSummary {
  const data = meta?.additionalData;
  if (!data) return { ...EMPTY_REVIEWS_SUMMARY };

  const count = (key: keyof ReviewsSummary): number => {
    const value = data[key];
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
  };
  return {
    allCount: count("allCount"),
    visibleCount: count("visibleCount"),
    hiddenCount: count("hiddenCount"),
  };
}

/** The contract's low-rating rule: the barber or the branch got 2 stars or fewer. */
export function isLowRating(barberRating: number, branchRating: number): boolean {
  return barberRating <= 2 || branchRating <= 2;
}
