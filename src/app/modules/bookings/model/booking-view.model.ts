import { BannerTone } from "@shared/components/status-banner/status-banner.component";
import { StatusBadgeVariant } from "@shared/components/status-badge/status-badge.component";
import { InfoItem } from "@shared/components/info-list/info-list.component";
import { KeyFact } from "@shared/components/key-facts/key-facts.component";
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

/** The note shown for a booking that ended without being completed (cancelled, rejected…). */
export interface BookingBanner {
  tone: BannerTone;
  icon: string;
  title: string;
  /** What happened (may be empty — a cancellation has its own card). */
  text: string | null;
}

/** Everything the page shows, formatted once per booking and language. */
export interface BookingView {
  number: string;
  dateLong: string;
  time: string;
  duration: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  typeLabel: string;
  /** Regular bookings show no type badge (like the list); VIP and Home do. */
  showType: boolean;
  typeVariant: StatusBadgeVariant;
  barber: string;
  /** "4.9", or `null` while the barber has no reviews. */
  rating: string | null;
  /** Home bookings have no chair. */
  chair: string | null;
  branch: string;
  /** Home bookings only. In the CUSTOMER's language, so it is shown with `dir="auto"`. */
  homeAddress: string | null;
  /** The customer's notes for the barber (Home bookings only). */
  homeNotes: string | null;
  /** Opens the home pin in Google Maps (`https://maps.google.com/?q=lat,lng`); null without a pin. */
  mapUrl: string | null;
  items: Array<{ name: string; duration: string; price: string }>;
  subtotal: string;
  total: string;
  /** Paid fully with points: nothing was transferred, so the total reads "Paid with points". */
  paidWithPoints: boolean;
  /** The subtotal row shows when there are several services OR points took something off. */
  showSubtotal: boolean;
  /** "−EGP 50" — the coupon discount; null when no coupon was used. */
  couponDiscount: string | null;
  /** The code of that coupon ("SUMMER20"). */
  couponCode: string | null;
  /** "−EGP 40" — the points discount; null when no points were used. */
  pointsDiscount: string | null;
  /** "400 points" — what the discount cost; null when no points were used. */
  pointsUsed: string | null;
  /** What happened to the points of a booking that ended without a visit; null otherwise. */
  pointsNote: string | null;
  methodLabel: string;
  methodIcon: string;
  customerId: number;
  customerName: string;
  customerPhone: string;
  visits: string;
  missed: string;
  /** The customer has missed at least one booking. */
  hasMissed: boolean;
  refund: {
    statusLabel: string;
    statusVariant: StatusBadgeVariant;
    amount: string;
    fee: string | null;
  } | null;
  /** The server allows "Start session" right now (`actions.canStart`). */
  canStart: boolean;
  /** The server allows "End session" right now. */
  canEnd: boolean;
  /** The server allows "Missed" right now (`actions.canNoShow`): not once the session was started. */
  canNoShow: boolean;
  /** Pending / confirmed and not ended: the branch may cancel it. */
  canCancel: boolean;
  /** The server allows "Change barber" right now (`actions.canReassign`). */
  canReassign: boolean;
  /** A refund is owed and the branch can record that it sent it (`actions.canMarkRefunded`). */
  canRefund: boolean;
  /** Card bookings only — null for InstaPay / wallet / points. */
  card: {
    /** "Visa •••• 4242". */
    cardLabel: string;
    statusLabel: string;
    statusVariant: StatusBadgeVariant;
    /** Set only when the automatic refund to Paymob failed. */
    failureMessage: string | null;
    /** The refund amount, formatted. */
    refundAmount: string;
    paidAt: string;
    refundedAt: string | null;
  } | null;
  /** The automatic refund to Paymob failed: shows "Retry refund" (`actions.canRetryCardRefund`). */
  canRetryCardRefund: boolean;
  /** Shows "Refunded from Paymob" next to Retry (`actions.canMarkCardRefunded`). */
  canMarkCardRefunded: boolean;
  /** Cancelled bookings only. */
  cancellation: {
    byBranch: boolean;
    /** The staff member (branch cancellations only). */
    by: string | null;
    when: string;
    /** What the staff wrote, or the reason the customer picked; null when there is none. */
    reason: string | null;
  } | null;
  /** "Friday, November 20, 2026 · 7:00 PM – 7:50 PM". */
  subtitle: string;
  /** What state the booking is in and what can be done — one short sentence (none once it ended). */
  message: string | null;
  /** "2 services". */
  servicesCount: string;
  /** The cancellation details (Cancelled bookings only). */
  cancellationRows: InfoItem[];
  /** Amount and fee of the refund (when the booking has one). */
  refundRows: InfoItem[];
  /** The four overview tiles: date & time, duration, barber, total. */
  facts: KeyFact[];
  /** Index in {@link STEPS} the booking is at, or `null` when it ended another way (banner). */
  step: number | null;
  /** A Completed booking: every step is finished. */
  stepsDone: boolean;
  banner: BookingBanner | null;
  /** Shown to the customer; set for Rejected and PaymentRejected bookings only. */
  rejectionReason: string | null;
  /** Where the booking is: branch, chair or home address. */
  location: InfoItem[];
  /** Initials-based avatar of the customer, the phone to call. */
  customerContact: string;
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

