import { ReviewsQuery } from "./review.model";

/** One report on a card, already formatted. */
export interface ReviewReportView {
  id: number;
  customerId: number;
  customerName: string;
  /** "Offensive" */
  reason: string;
  date: string;
  note: string | null;
  /** "Closed by Mona Samir · Oct 16, 2026"; null while the report is open. */
  resolvedText: string | null;
}

/** One review card, formatted once per page and language. */
export interface ReviewCard {
  id: number;
  customerId: number;
  customerName: string;
  bookingId: number;
  bookingNumber: string;
  /** "Oct 18, 2026, 3:20 PM" (Cairo). */
  date: string;
  barberName: string;
  barberRating: number;
  /** The two scores and "/5" in the language's digits. */
  barberScore: string;
  branchScore: string;
  outOf: string;
  branchName: string;
  branchRating: number;
  barberStarsLabel: string;
  branchStarsLabel: string;
  /** "Haircut · Beard trim". */
  items: string;
  /** The same items one by one — shown as chips. */
  itemList: string[];
  comment: string | null;
  isLowRating: boolean;
  isHidden: boolean;
  /** "Hidden by Mona Samir · Oct 16, 2026" while hidden. */
  hiddenText: string | null;
  /** The internal note, while hidden. */
  hideNote: string | null;
  openReportsCount: number;
  reports: ReviewReportView[];
}

/** A barber as the filter needs it. */
export interface ReviewBarberOption {
  id: number;
  fullName: string;
}

export type Filters = Pick<
  ReviewsQuery,
  "branchId" | "barberId" | "stars" | "lowRatingOnly" | "search"
>;

/** The list tabs, in order. */
export type ReviewTabKey = "all" | "visible" | "hidden" | "reported";
