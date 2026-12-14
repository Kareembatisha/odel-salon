import { StatusBadgeVariant } from "@shared/components/status-badge/status-badge.component";
import { KeyFact } from "@shared/components/key-facts/key-facts.component";
import { InfoItem } from "@shared/components/info-list/info-list.component";
import { MockCustomer } from "@core/mock/mock-db";
import { CustomerDetails, CustomerPointsEntry } from "./customer.model";
import { PaginationMeta } from "@shared/model/api_response.model";
import { BranchListItem } from "../../branches/model/branch.model";

export type ViewState = "loading" | "ready" | "notFound" | "failed";

/** The two panels under the figures. */
export type ProfileTab = "bookings" | "points";

/** The points history loads the first time its tab opens (and again on a retry). */
export type PointsState = "idle" | "loading" | "ready" | "failed";

/** One row of the points history, formatted once per page and language. */
export interface PointsRow {
  id: number;
  typeLabel: string;
  typeVariant: StatusBadgeVariant;
  /** "+300" / "−300". */
  points: string;
  /** Adds to the balance (green) or takes from it. */
  positive: boolean;
  /** The booking behind the row (opens its details); null when there is none. */
  bookingId: number | null;
  bookingNumber: string | null;
  /** When it happened. */
  date: string;
  /** "Expires Jun 3, 2027" — only on rows that ADD points and have an expiry date. */
  expires: string | null;
}

/** One of the customer's latest bookings, formatted once per customer and language. */
export interface CustomerBookingRow {
  id: number;
  number: string;
  /** Regular bookings show no badge — only VIP and Home do. */
  typeLabel: string | null;
  typeVariant: StatusBadgeVariant;
  when: string;
  services: string;
  /** "Karim Adel · Nasr City". */
  where: string;
  amount: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  /** "Cancelled by customer" / "Cancelled by branch" — Cancelled bookings only. */
  cancelledBy: string | null;
  /** "Refund waiting · EGP 96" — Cancelled / Expired / Missed bookings only. */
  refundText: string | null;
  refundWaiting: boolean;
  /** "EGP 70 fee" — missed bookings only. */
  feeText: string | null;
  /** Nothing was transferred: the points paid for the whole booking (`totalPrice` 0). */
  paidWithPoints: boolean;
  /** "4" stars of a rated completed booking. */
  rating: string | null;
}

/** Everything the page shows, formatted once per customer and language. */
export interface CustomerView {
  name: string;
  phone: string;
  email: string;
  imageUrl: string | null;
  /** "Customer since Mar 4, 2026". */
  since: string;
  visits: string;
  missed: string;
  /** "Last missed: Sep 3, 2026" — null when the customer never missed a booking. */
  lastMissed: string | null;
  /** The figures under the hero: visits, missed bookings, all bookings, points. */
  facts: KeyFact[];
  /** Phone and email, as rows. */
  contact: InfoItem[];
  /** All bookings ("All bookings (14)"); the link is hidden when there are none. */
  bookingsCount: number;
  bookingsCountText: string;
  bookings: CustomerBookingRow[];
}

/** Everything one table row / card shows, worked out once per response and language. */
export interface CustomerRow {
  id: number;
  name: string;
  phone: string;
  visits: string;
  /** "Never", "Today", "Yesterday" or a date. */
  lastVisit: string;
  missed: string;
  /** At least one no-show: the count is highlighted. */
  hasMissed: boolean;
}

/** What the list needs to know about one customer, worked out from the bookings in scope. */
export interface CustomerStats {
  customer: MockCustomer;
  visitsCount: number;
  missedCount: number;
  lastVisitDate: string | null;
  /** `startAt` of the latest booking of any status (the list order), or null without bookings. */
  latestStartAt: string | null;
  visitedThisMonth: boolean;
}

/** What reading one customer can come to — "gone" is not the same as "couldn't load". */
export type CustomerLoadResult =
  { kind: "ok"; customer: CustomerDetails } | { kind: "notFound" } | { kind: "failed" };

/** One page of the points history. */
export type CustomerPointsResult =
  | { kind: "ok"; entries: CustomerPointsEntry[]; meta: PaginationMeta | null; balance: number }
  | { kind: "notFound" }
  | { kind: "failed" };

export type CustomerBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;

/** A last visit is shown as "Never", "Today", "Yesterday" or a date. */
export type LastVisit =
  { kind: "never" } | { kind: "today" } | { kind: "yesterday" } | { kind: "date"; day: string };
