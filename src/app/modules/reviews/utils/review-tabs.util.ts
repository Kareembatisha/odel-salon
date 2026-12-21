import { PaginationMeta } from "@shared/model/api_response.model";
import { ReviewTab, ReviewsSummary } from "../model/review.model";
import { ReviewTabKey } from "../model/review-view.model";

export const REVIEW_TABS: readonly ReviewTabKey[] = ["all", "visible", "hidden", "reported"];

const TAB_VALUES: Record<ReviewTabKey, ReviewTab> = {
  all: ReviewTab.All,
  visible: ReviewTab.Visible,
  hidden: ReviewTab.Hidden,
  reported: ReviewTab.Reported,
};

export function reviewTabValue(tab: ReviewTabKey): ReviewTab {
  return TAB_VALUES[tab];
}

/** Which count of the summary a tab shows. */
export const TAB_COUNT_KEY: Record<ReviewTabKey, keyof ReviewsSummary> = {
  all: "allCount",
  visible: "visibleCount",
  hidden: "hiddenCount",
  reported: "reportedCount",
};

export const EMPTY_REVIEWS_SUMMARY: ReviewsSummary = {
  allCount: 0,
  visibleCount: 0,
  hiddenCount: 0,
  reportedCount: 0,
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
    reportedCount: count("reportedCount"),
  };
}

/** The API sends UTC times without a "Z"; add it so they aren't read as the browser's local time. */
export function asUtcIso(iso: string): string {
  return /(Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`;
}

/** The contract's low-rating rule: the barber or the branch got 2 stars or fewer. */
export function isLowRating(barberRating: number, branchRating: number): boolean {
  return barberRating <= 2 || branchRating <= 2;
}
