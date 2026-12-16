/**
 * report.model.ts — data contracts for the Reports (admin) feature.
 * Mirrors API Contract — Reports (GET /reports, GET /reports/barbers, GET /reports/export).
 *
 * Dates are salon (Cairo) dates, `yyyy-MM-dd`; a booking counts on its working day. All amounts are
 * EGP (money paid by transfer); rates and percents have one decimal. Weekdays everywhere are
 * 0 = Sunday … 6 = Saturday.
 */

import { BookingType, PaymentMethod } from "@modules/bookings/model/booking.model";

/** A custom range is at most this many days (inclusive). */
export const REPORT_MAX_CUSTOM_DAYS = 366;

/** Above this many days the revenue chart shows one bar per month. */
export const REPORT_DAILY_BARS_MAX_DAYS = 62;

/** `period` of the report calls. */
export enum ReportPeriod {
  Today = 0,
  Last7Days = 1,
  /** The API's default. */
  Last30Days = 2,
  ThisYear = 3,
  /** Needs `from` and `to`. */
  Custom = 4,
}

/** `revenue.granularity`. */
export enum RevenueGranularity {
  Daily = 0,
  /** Periods longer than 62 days; a bar's `date` is the 1st of its month. */
  Monthly = 1,
}

/** `mostBooked[].itemType`. */
export enum ReportItemType {
  Service = 0,
  Package = 1,
  Offer = 2,
}

/** `format` of the export. */
export enum ExportFormat {
  /** The API's default. */
  Excel = 0,
  Pdf = 1,
}

/** The filters of GET /reports and GET /reports/barbers (all optional but the period). */
export interface ReportQuery {
  /** Undefined = every branch. */
  branchId?: number;
  period: ReportPeriod;
  /** `yyyy-MM-dd`, inclusive — only for {@link ReportPeriod.Custom}. */
  from?: string;
  to?: string;
  /** Booking type; undefined = every type. */
  type?: BookingType;
}

/** GET /reports/export query: the page's filters plus the file format and the barber table's branch. */
export interface ReportExportQuery extends ReportQuery {
  format: ExportFormat;
  /** The branch picked in the Barber performance table; omitted = follows `branchId`. */
  barberBranchId?: number;
}

/** The file the export returns, as a blob (the API names it in Content-Disposition). */
export interface ExportedFile {
  blob: Blob;
  /** From Content-Disposition; null when the header isn't readable. */
  filename: string | null;
}

// ============================================================
// GET /reports → data
// ============================================================

/** The period shown and the one "vs previous period" compares with. */
export interface ReportPeriodRange {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
}

/**
 * The figures at the top. The four `…Change` / rate / rating fields are null when there is nothing
 * to compute (no revenue before, no reviews…).
 */
export interface ReportSummary {
  /** Completed bookings + no-show fees. */
  revenue: number;
  revenueChangePercent: number | null;
  /** Every booking except rejected / expired requests. */
  bookingsCount: number;
  completedCount: number;
  cancelledCount: number;
  noShowCount: number;
  /** No-shows / (completed + no-shows), in %. */
  missedRate: number | null;
  /** In percentage points; negative = better. */
  missedRateChange: number | null;
  /** The no-show fees. */
  penaltiesTotal: number;
  pointsUsed: number;
  /** EGP those points took off. */
  pointsDiscount: number;
  /** All customers' current balance — ignores the filters. */
  customersPointsBalance: number;
  /** Branch stars from the reviews of the period's bookings. */
  averageRating: number | null;
  reviewsCount: number;
}

export interface RevenueBar {
  /** The day, or the 1st of the month. */
  date: string;
  revenue: number;
  /** A day every selected branch is closed (draw the short grey bar). */
  isClosed: boolean;
}

export interface RevenueReport {
  granularity: RevenueGranularity;
  /** Every day / month of the period, empty ones included. */
  bars: RevenueBar[];
  /** The highest bar; null when there is no revenue. */
  best: RevenueBar | null;
  /** The two weekdays with the most revenue (periods of 7 days or more, otherwise empty). */
  busiestDays: number[];
  /** Weekdays every selected branch is closed. */
  closedDays: number[];
}

/** Always three, in the order Regular, VIP, Home (count 0 when none). */
export interface BookingTypeShare {
  type: BookingType;
  count: number;
  percent: number;
}

/** Always four, in the order InstaPay, MobileWallet, Card, Points (count/revenue 0 when none). */
export interface PaymentMethodShare {
  method: PaymentMethod;
  revenue: number;
  percent: number;
  bookingsCount: number;
}

export interface MostBookedItem {
  itemType: ReportItemType;
  id: number;
  nameAr: string;
  nameEn: string;
  count: number;
}

export interface PeakHoursDay {
  dayOfWeek: number;
  /** One per hour of {@link PeakHours.hours}. */
  counts: number[];
}

export interface PeakHours {
  /** The columns (0 – 23, salon time) in working order; an overnight branch continues past midnight (… 23, 0, 1). */
  hours: number[];
  /** The rows, Saturday first, one per open day. */
  days: PeakHoursDay[];
  /** Shade a cell by `count / maxCount`. */
  maxCount: number;
  busiestDay: number | null;
  /** The busiest two consecutive hours (19 – 21 = 7 – 9 PM); null when there are no bookings. */
  peakFromHour: number | null;
  peakToHour: number | null;
}

/** One row of the branch comparison (every branch, highest revenue first). */
export interface BranchComparisonRow {
  branchId: number;
  nameAr: string;
  nameEn: string;
  revenue: number;
  bookingsCount: number;
  missedRate: number | null;
  averageRating: number | null;
}

export interface ReportData {
  period: ReportPeriodRange;
  summary: ReportSummary;
  revenue: RevenueReport;
  bookingTypes: BookingTypeShare[];
  paymentMethods: PaymentMethodShare[];
  /** Up to 6 booking lines, most booked first. */
  mostBooked: MostBookedItem[];
  peakHours: PeakHours;
  branches: BranchComparisonRow[];
}

// ============================================================
// GET /reports/barbers → data[]
// ============================================================

/** Sorted by completed sessions, then revenue, then name. */
export interface BarberReportRow {
  barberId: number;
  fullName: string;
  imageUrl: string | null;
  /** False = a suspended barber who still had bookings in the period. */
  isActive: boolean;
  completedSessions: number;
  /** Completed bookings + the no-show fees of the barber's bookings. */
  revenue: number;
  /** Null when there are no reviews. */
  averageRating: number | null;
  reviewsCount: number;
  noShows: number;
  homeVisits: number;
}
