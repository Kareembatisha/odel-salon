import { ReportPeriod } from "./report.model";
import { BookingType } from "@modules/bookings/model/booking.model";

export interface HeatCell {
  /** The count with the language's digits; empty for a cell with no bookings. */
  text: string;
  level: 0 | 1 | 2 | 3 | 4;
  title: string;
}

/** One bar, ready to draw. */
export interface ChartBar {
  height: number;
  label: string;
  /** Written on hover and read by screen readers: "Oct 15 — EGP 11,550". */
  title: string;
  closed: boolean;
  best: boolean;
  showLabel: boolean;
}

/** One figure of the top row. */
export interface Kpi {
  id: string;
  label: string;
  icon: string;
  value: string;
  /** A second line under the value ("258 completed · 9 cancelled"). */
  detail: string | null;
  /** "+9.0% vs previous period"; null when there is nothing to compare. */
  change: string | null;
  /** The change is an improvement (green), a worsening (red), or neutral (null / no change). */
  good: boolean | null;
}

/** A line of a share list (booking types, most booked). */
export interface ShareRow {
  key: string;
  label: string;
  badge: string | null;
  value: string;
  /** 0 – 100: the width of its bar. */
  width: number;
}

/** The filters on top of the page. Every one of them but the period is optional. */
export interface ReportFilters {
  /** Undefined = every branch. */
  branchId?: number;
  period: ReportPeriod;
  /** Custom period only (`yyyy-MM-dd`). */
  from: string;
  to: string;
  /** Booking type; undefined = every type. */
  type?: BookingType;
}

/** What is wrong with a custom range, or `ok`. */
export type RangeProblem = "ok" | "required" | "invalid" | "order" | "tooLong";
