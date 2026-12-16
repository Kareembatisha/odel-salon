/**
 * Overview (admin) — `GET /overview` and `GET /overview/counters`, exactly as the API contract
 * describes them. Every time string is salon-local (Cairo) without an offset: never parse it as UTC.
 */

/** `type` of a booking: how the customer is served. */
export enum OverviewBookingType {
  Regular = 0,
  Vip = 1,
  Home = 2,
}

/** `status` of a booking that has not started yet. */
export enum OverviewBookingStatus {
  PendingReview = 0,
  Confirmed = 1,
}

/** `chairs[].type` (only the types the branch offers). */
export enum OverviewChairType {
  Regular = 0,
  Vip = 1,
}

/** `barbers.items[].status` — the list arrives already sorted in this order. */
export enum OverviewBarberStatus {
  InSession = 0,
  HomeVisit = 1,
  Available = 2,
  Off = 3,
}

/** `hours.items[].state`. */
export enum OverviewHourState {
  Past = 0,
  Current = 1,
  Upcoming = 2,
}

export interface OverviewItemName {
  nameAr: string;
  nameEn: string;
}

export interface OverviewSummary {
  revenue: number;
  revenueLastWeek: number;
  /** The same weekday last week the revenue is compared with ("2026-10-11"). */
  lastWeekDate: string;
  /** `null` when there was nothing last week. */
  revenueChangePercent: number | null;
  sessionsCount: number;
  doneCount: number;
  inSessionCount: number;
  leftCount: number;
  missedCount: number;
  /** Percent; `null` when it can't be worked out. */
  weekMissedRate: number | null;
  /** Percentage points vs the same days last week (positive = worse); can be `null`. */
  weekMissedRateChange: number | null;
  averageRating: number | null;
  reviewsCount: number;
}

export interface OverviewInSession {
  bookingId: number;
  bookingNumber: string;
  type: OverviewBookingType;
  customerName: string;
  barberId: number;
  barberName: string;
  items: OverviewItemName[];
  startAt: string;
  startedAt: string | null;
  expectedEndAt: string | null;
  homeAddress: string | null;
}

export interface OverviewNext {
  bookingId: number;
  bookingNumber: string;
  status: OverviewBookingStatus;
  type: OverviewBookingType;
  customerName: string;
  barberId: number;
  barberName: string;
  items: OverviewItemName[];
  startAt: string;
  totalPrice: number;
  pointsUsed: number;
  /** The time passed and it hasn't started or ended. */
  isLate: boolean;
  /** The source of truth for an active "Start session" button. */
  canStart: boolean;
  homeAddress: string | null;
}

export interface OverviewNeedsAction {
  paymentReviews: {
    count: number;
    lateCount: number;
    oldestWaitingMinutes: number | null;
    targetMinutes: number;
  };
  /** InstaPay / wallet refunds only — card refunds are automatic (see `cardRefundIssues`). */
  refunds: { count: number; amount: number };
  /** Card refunds that failed in this branch; opens the failed card refunds list. */
  cardRefundIssues: { count: number; amount: number };
  lowRatings: { count: number; days: number };
  homeVisits: {
    count: number;
    /** `null` = none left today. */
    next: { bookingId: number; startAt: string; barberName: string; address: string } | null;
  };
}

export interface OverviewChair {
  type: OverviewChairType;
  total: number;
  busy: number;
}

export interface OverviewBarber {
  barberId: number;
  fullName: string;
  status: OverviewBarberStatus;
}

export interface OverviewHourItem {
  hour: number;
  count: number;
  state: OverviewHourState;
}

export interface OverviewData {
  branch: { id: number; nameAr: string; nameEn: string };
  /** "2026-10-18" — today in salon time. */
  date: string;
  /** "2026-10-18T19:20:00" — the "updated 7:20 PM" text. */
  generatedAt: string;
  summary: OverviewSummary;
  inSession: OverviewInSession[];
  next: OverviewNext[];
  needsAction: OverviewNeedsAction;
  chairs: OverviewChair[];
  barbers: { presentCount: number; totalCount: number; items: OverviewBarber[] };
  hours: {
    /** `null` (and no items) when the branch is closed today. */
    openTime: string | null;
    closeTime: string | null;
    items: OverviewHourItem[];
    peakHour: number | null;
    peakCount: number | null;
  };
}

/** `GET /overview/counters` — the sidebar badges. */
export interface OverviewCounters {
  todayBookingsCount: number;
  paymentReviewsCount: number;
  lowRatingsCount: number;
  cardRefundIssuesCount: number;
}
