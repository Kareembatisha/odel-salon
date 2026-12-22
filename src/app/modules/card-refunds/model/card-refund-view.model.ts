import { BranchListItem } from "../../branches/model/branch.model";

/** One row of the "Failed refunds" list, formatted once per response and language. */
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
  /** "Card" / "Wallet". */
  methodLabel: string;
  methodIcon: string;
  /** "Visa •••• 4242", or the wallet type as the server sends it. */
  cardLabel: string;
  /** Only the Paymob dashboard can refund it: no "Retry refund", show where to search instead. */
  manualRefundOnly: boolean;
  /** What to search for in the Paymob dashboard. */
  reference: string;
  amount: string;
  failureMessage: string;
  paidAt: string;
  failedAt: string;
}

export type CardRefundBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;
