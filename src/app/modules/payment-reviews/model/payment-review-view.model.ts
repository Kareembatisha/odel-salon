import { StatusBadgeVariant } from "@shared/components/status-badge/status-badge.component";
import { BranchListItem } from "../../branches/model/branch.model";

/** Everything one review card shows, worked out once per response and language. */
export interface ReviewCard {
  id: number;
  /** `#489` — the list has no booking number, only the id. */
  idLabel: string;
  /** Regular bookings show no badge — only VIP and Home do. */
  typeLabel: string | null;
  typeVariant: StatusBadgeVariant;
  startDate: string;
  startTime: string;
  customerName: string;
  customerPhone: string;
  services: string;
  methodLabel: string;
  methodIcon: string;
  /** The amount to transfer — what the screenshot has to be compared with (0 with points). */
  amount: string;
  /** Paid fully with points: nothing to transfer, so no screenshot — only Approve / Reject. */
  paidWithPoints: boolean;
  /** The transfer screenshot; null when there is none (always so when paid with points). */
  proofUrl: string | null;
  /** InstaPay / wallet only — shown when there is no screenshot to look at. */
  senderAccount: string | null;
  senderPhone: string | null;
  /** "12 min" / "1 h 5 min" — ToReview only. */
  waiting: string | null;
  isLate: boolean;
  /** Current status of the booking (shown on the reviewed tabs). */
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  /** Already resent proof at least once after a non-final reject. */
  proofResubmitCount: number;
  /** Whether Reject can offer "ask for a new proof" instead of only "reject for good". */
  canRequestNewProof: boolean;
}

export type ReviewBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;
