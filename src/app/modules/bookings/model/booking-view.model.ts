import { BannerTone } from "@shared/components/status-banner/status-banner.component";
import { StatusBadgeVariant } from "@shared/components/status-badge/status-badge.component";
import {
  BookingDetails,
  BookingStatus,
  BookingTab,
  BookingType,
  BookingsQuery,
  RefundStatus,
} from "./booking.model";
import { BranchListItem } from "../../branches/model/branch.model";

/** One barber the booking can be moved to. */
export interface ReassignOption {
  id: number;
  label: string;
}

export type ViewState = "loading" | "ready" | "notFound" | "failed";

/** A state next to a card's title. */
export interface BookingPill {
  label: string;
  variant: StatusBadgeVariant;
}

/** One step of the booking's life: "finished" is the last one, reached. */
export interface BookingStep {
  label: string;
  state: "done" | "current" | "todo" | "finished";
}

/** The note shown for a booking that ended without being completed (cancelled, rejected…). */
export interface BookingAlert {
  tone: BannerTone;
  icon: string;
  title: string;
  text: string | null;
  /** When, why, and the refund: "Cancelled on", "Note", "Refund waiting"… */
  rows: Array<{ label: string; value: string }>;
}

/** Everything the details page shows, formatted once per booking and language. */
export interface BookingView {
  number: string;
  /** "Dec 20, 2026". */
  date: string;
  /** "Today · 7:00 PM – 7:50 PM" / "Friday, Nov 13 · …". */
  schedule: string;
  duration: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  typeLabel: string;
  typeVariant: StatusBadgeVariant;
  /** Empty when the booking ended another way (then `alert` says how). */
  steps: BookingStep[];
  alert: BookingAlert | null;

  branchId: number;
  branch: string;
  /** "Chair VIP 1" — a home visit says so instead of a chair. */
  spot: string | null;
  hasChair: boolean;
  /** Home bookings only. In the CUSTOMER's language, so it is shown with `dir="auto"`. */
  homeAddress: string | null;
  /** The customer's notes for the barber (Home bookings only). */
  homeNotes: string | null;
  /** Opens the home pin in Google Maps (`https://maps.google.com/?q=lat,lng`); null without a pin. */
  mapUrl: string | null;
  barber: string;
  /** "4.9", or `null` while the barber has no reviews. */
  rating: string | null;

  /** "2 services". */
  servicesCount: string;
  items: Array<{ name: string; otherName: string | null; duration: string; price: string }>;
  subtotal: string;
  /** "−EGP 50" — the coupon discount; null when no coupon was used. */
  couponDiscount: string | null;
  couponCode: string | null;
  /** "−EGP 40" — the points discount; null when no points were used. */
  pointsDiscount: string | null;
  pointsCount: string;
  /** What happened to the points of a booking that ended without a visit; null otherwise. */
  pointsNote: string | null;
  /** "Total paid", or only "Total" while nothing was accepted. */
  totalLabel: string;
  total: string;
  methodLabel: string;

  customerId: number;
  customerName: string;
  customerPhone: string;
  /** "14 visits · 1 missed". */
  attendance: string;
  /** The two parts of the reliability bar; both 0 for a customer who never had a booking. */
  keptPct: number;
  missedPct: number;

  /** InstaPay / wallet transfer — null for Points / Card (there is no proof to check). */
  transfer: {
    title: string;
    status: BookingPill | null;
    senderAccount: string | null;
    senderPhone: string | null;
    proofUrl: string | null;
  } | null;
  /** Card bookings only — null for InstaPay / wallet / points. */
  card: {
    /** "Visa •••• 4242". */
    cardLabel: string;
    statusLabel: string;
    statusVariant: StatusBadgeVariant;
    /** Set only when the automatic refund to Paymob failed. */
    failureMessage: string | null;
    refundAmount: string;
  } | null;
  refundAmount: string | null;

  /** Waiting for its payment review: the next step is the review queue. */
  needsReview: boolean;
  // What the server allows right now (`actions.*`).
  canStart: boolean;
  canEnd: boolean;
  /** Not once the session was started. */
  canNoShow: boolean;
  canCancel: boolean;
  canReassign: boolean;
  /** A refund is owed and the branch can record that it sent it. */
  canRefund: boolean;
  /** The automatic refund to Paymob failed: "Retry refund" and "Refunded from Paymob". */
  canRetryCardRefund: boolean;
  canMarkCardRefunded: boolean;
}

/** Everything one table row / card shows, worked out once per response and language. */
export interface BookingRow {
  id: number;
  number: string;
  /** Regular bookings show no badge — only VIP and Home do. */
  typeLabel: string | null;
  typeVariant: StatusBadgeVariant;
  date: string;
  time: string;
  customerName: string;
  customerPhone: string;
  services: string;
  barber: string;
  /** What the customer transferred; "Paid with points" when nothing was (method Points). */
  amount: string;
  paidWithPoints: boolean;
  methodLabel: string;
  methodIcon: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  /** "Refund waiting · EGP 96" — Cancelled / Expired / Missed bookings only. */
  refundText: string | null;
  refundWaiting: boolean;
  /** "EGP 24 fee" — missed bookings only. */
  feeText: string | null;
}

/** What reading one booking can come to — "gone" is not the same as "couldn't load". */
export type BookingLoadResult =
  { kind: "ok"; booking: BookingDetails } | { kind: "notFound" } | { kind: "failed" };

/** Filters the list screen can change (everything in the query except paging and the branch). */
export /** What a link into the list can pre-select (the Overview's cards): branch, tab and filters. */
interface BookingsPreset {
  branchId?: number;
  tab?: BookingTab;
  statuses?: BookingStatus[];
  type?: BookingType;
  refundStatus?: RefundStatus;
}

export type BookingFilters = Partial<
  Pick<
    BookingsQuery,
    "tab" | "barberId" | "type" | "statuses" | "dateFrom" | "dateTo" | "refundStatus" | "search"
  >
>;

export type BookingBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;

/** A barber of the selected branch, for the barber filter (suspended ones too: old bookings keep them). */
export interface BookingBarberOption {
  id: number;
  fullName: string;
}

