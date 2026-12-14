import { StatusBadgeVariant } from "@shared/components/status-badge/status-badge.component";
import { KeyFact } from "@shared/components/key-facts/key-facts.component";
import { InfoItem } from "@shared/components/info-list/info-list.component";
import { CouponListItem, CouponsQuery, DiscountType } from "./coupon.model";
import { BookingType } from "@modules/bookings/model/booking.model";

export type ViewState = "loading" | "ready" | "failed";

/** Everything the template shows, formatted once per coupon and language. */
export interface CouponView {
  code: string;
  name: string;
  /** "20%" or "EGP 30" with the cap ("Up to EGP 50") when there is one. */
  discount: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  facts: KeyFact[];
  rule: string[];
  info: InfoItem[];
  canToggle: boolean;
  stopped: boolean;
  canDelete: boolean;
  usedCount: number;
}

/** A branch as the picker needs it. */
export interface BranchOption {
  id: number;
  nameAr: string;
  nameEn: string;
}

/** One row of the table, formatted once per page and language. */
export interface CouponRow {
  id: number;
  code: string;
  name: string;
  discount: string;
  /** "Up to EGP 50" for a capped percent coupon. */
  cap: string | null;
  /** "Dec 1, 2026 – Dec 31, 2026" or "… – No end" (the card on a narrow screen). */
  dates: string;
  /** "Ends Dec 31, 2026" / "Starts Dec 20, 2026" — shown under the status badge. */
  dateHint: string;
  usage: string;
  usagePercent: number;
  hasLimit: boolean;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  usedCount: number;
  canToggle: boolean;
  stopped: boolean;
  canDelete: boolean;
  source: CouponListItem;
}

/** A rule that failed: the API field (shown in the toast) and the i18n key of the message. */
export interface Problem {
  field: string;
  key: string;
}

export type ListQuery = Omit<CouponsQuery, "statuses">;

/** The form's raw value. Numbers are strings because the text field is a string value accessor. */
export interface CouponFormValue {
  code: string;
  nameAr: string;
  nameEn: string;
  discountType: DiscountType;
  discountValue: string;
  maxDiscountAmount: string;
  minOrderAmount: string;
  startDate: string;
  endDate: string;
  usageLimit: string;
  perCustomerLimit: string;
  firstBookingOnly: boolean;
  allBranches: boolean;
  branchIds: number[];
  bookingTypes: BookingType[];
}

export type Translate = (key: string, params?: object) => string;

/** What decides a coupon's status. */
export interface CouponStatusInput {
  startDate: string;
  endDate: string | null;
  usageLimit: number | null;
  usedCount: number;
  stoppedAt: string | null;
}

/** The list tabs. "Ended" groups Ended and LimitReached (the contract's tabs). */
export type CouponTab = "all" | "active" | "scheduled" | "ended" | "stopped";

/** What the rule preview needs: the form's values, already parsed (null = not set / not valid yet). */
export interface CouponRuleInput {
  discountType: DiscountType;
  discountValue: number | null;
  maxDiscountAmount: number | null;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  firstBookingOnly: boolean;
  allBranches: boolean;
  branchCount: number;
  bookingTypes: BookingType[];
}
