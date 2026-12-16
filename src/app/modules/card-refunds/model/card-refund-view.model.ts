import { BranchListItem } from "../../branches/model/branch.model";

/** One row of the "Failed card refunds" list, formatted once per response and language. */
export interface CardRefundRow {
  /** The row's identity for `app-data-table` — same value as `paymentId`. */
  id: number;
  paymentId: number;
  bookingId: number;
  bookingNumber: string;
  /** False when the booking was never paid: show the row without a link to it. */
  canOpenBooking: boolean;
  branch: string;
  customerName: string;
  customerPhone: string;
  /** "Visa •••• 4242". */
  cardLabel: string;
  amount: string;
  failureMessage: string;
  paidAt: string;
  failedAt: string;
}

export type CardRefundBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;
