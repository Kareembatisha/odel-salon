import { BookingType, PaymentMethod } from "@modules/bookings/model/booking.model";
import {
  BarberReportRow,
  BookingTypeShare,
  BranchComparisonRow,
  MostBookedItem,
  PaymentMethodShare,
  PeakHours,
  REPORT_DAILY_BARS_MAX_DAYS,
  ReportData,
  ReportItemType,
  ReportPeriodRange,
  ReportQuery,
  RevenueBar,
  RevenueGranularity,
} from "@modules/reports/model/report.model";
import {
  daysBetween,
  eachDay,
  resolvePeriod,
  weekdayOf,
} from "../../modules/reports/utils/report-range.util";
import type { MockDb } from "./mock-db";

/**
 * The mock's numbers. There aren't enough mock bookings to report on, so a report is GENERATED:
 * deterministic (the same filters always give the same figures, a day's revenue never changes
 * between two periods that both contain it) and internally consistent (bookings = completed +
 * cancelled + no-shows, the missed rate is computed from them, the bars add up to the revenue, the
 * types add up to the bookings, the previous period is worked out with the same function).
 *
 * Friday is closed in every branch (the grey bar), Thursday and Saturday are the busiest days, and
 * the evening (7 – 9 PM) is the peak.
 */

const FRIDAY = 5;
/** Open days, Saturday first (the contract's order for the heat map). */
const OPEN_DAYS = [6, 0, 1, 2, 3, 4];
const WEEKDAY_FACTOR = [1.0, 0.85, 0.9, 1.0, 1.3, 0, 1.45];
const HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const HOUR_WEIGHT = [2, 3, 4, 4, 4, 5, 6, 7, 8, 11, 12, 9, 5];
const TYPE_SHARE: Record<BookingType, number> = {
  [BookingType.Regular]: 0.62,
  [BookingType.Vip]: 0.29,
  [BookingType.Home]: 0.09,
};
/** In the contract's fixed order: InstaPay, MobileWallet, Card, Points. */
const PAYMENT_METHOD_ORDER = [
  PaymentMethod.InstaPay,
  PaymentMethod.MobileWallet,
  PaymentMethod.Card,
  PaymentMethod.Points,
];
const PAYMENT_METHOD_SHARE: Record<PaymentMethod, number> = {
  [PaymentMethod.InstaPay]: 0.45,
  [PaymentMethod.MobileWallet]: 0.22,
  [PaymentMethod.Card]: 0.23,
  [PaymentMethod.Points]: 0.1,
};
/** Average income of one completed booking, and the no-show fee. */
const AVG_TICKET = 210;
const NO_SHOW_FEE = 40;
/** A branch with fewer bookings than this has no rate / rating to show. */
const MIN_BOOKINGS_FOR_RATES = 20;

/** A stable number in [0, 1) for any list of parts. */
export function seeded(...parts: Array<string | number | undefined>): number {
  let h = 2166136261;
  for (const ch of parts.map((p) => String(p ?? "-")).join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
const round10 = (n: number): number => Math.round(n / 10) * 10;

/** The relative size of the branches, by position. */
function branchWeight(db: MockDb, branchId: number): number {
  const index = db.branches.findIndex((b) => b.id === branchId);
  return Math.max(0.35, 1 - Math.max(0, index) * 0.2);
}

/** One branch's revenue on one day. Friday is closed. */
function dayRevenue(
  db: MockDb,
  branchId: number,
  date: string,
  type: BookingType | undefined,
): number {
  const factor = WEEKDAY_FACTOR[weekdayOf(date)];
  if (factor === 0) return 0;

  const noise = 0.85 + 0.3 * seeded(branchId, date);
  const share = type === undefined ? 1 : TYPE_SHARE[type];
  return round10(7600 * branchWeight(db, branchId) * factor * noise * share);
}

/** The branches a report covers: the picked one, or every branch. */
function branchIdsOf(db: MockDb, branchId: number | undefined): number[] {
  return branchId === undefined ? db.branches.map((b) => b.id) : [branchId];
}

/** The revenue of every day of a range, for the selected branches. */
function dailyRevenue(
  db: MockDb,
  branchIds: number[],
  range: { from: string; to: string },
  type: BookingType | undefined,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const day of eachDay(range.from, range.to)) {
    out.set(
      day,
      branchIds.reduce((sum, id) => sum + dayRevenue(db, id, day, type), 0),
    );
  }
  return out;
}

interface Stats {
  revenue: number;
  bookings: number;
  completed: number;
  cancelled: number;
  noShows: number;
  penalties: number;
  missedRate: number | null;
  rating: number | null;
  reviews: number;
}

/** The totals of a range. Revenue is what the days add up to; the counts follow from it. */
function statsOf(
  db: MockDb,
  branchIds: number[],
  range: { from: string; to: string },
  type: BookingType | undefined,
): Stats {
  const revenue = [...dailyRevenue(db, branchIds, range, type).values()].reduce((a, b) => a + b, 0);
  const completed = Math.round(revenue / AVG_TICKET);
  const noShows = Math.round(
    completed * (0.04 + 0.03 * seeded(branchIds.join(), range.from, type)),
  );
  const cancelled = Math.round(completed * 0.035);
  const bookings = completed + cancelled + noShows;
  const reviews = Math.round(bookings * 0.18);

  return {
    revenue: revenue + noShows * NO_SHOW_FEE,
    bookings,
    completed,
    cancelled,
    noShows,
    penalties: noShows * NO_SHOW_FEE,
    missedRate: completed + noShows > 0 ? round1((noShows / (completed + noShows)) * 100) : null,
    rating:
      reviews > 0 ? round1(4.3 + 0.6 * seeded(branchIds.join(), range.from, type, "rating")) : null,
    reviews,
  };
}

function revenueBars(daily: Map<string, number>, granularity: RevenueGranularity): RevenueBar[] {
  if (granularity === RevenueGranularity.Daily) {
    return [...daily].map(([date, revenue]) => ({
      date,
      revenue,
      isClosed: weekdayOf(date) === FRIDAY,
    }));
  }

  const months = new Map<string, number>();
  for (const [date, revenue] of daily) {
    const month = `${date.slice(0, 7)}-01`;
    months.set(month, (months.get(month) ?? 0) + revenue);
  }
  return [...months].map(([date, revenue]) => ({ date, revenue, isClosed: false }));
}

function bookingTypeShares(stats: Stats, type: BookingType | undefined): BookingTypeShare[] {
  const order = [BookingType.Regular, BookingType.Vip, BookingType.Home];
  const counts = order.map((t) =>
    type === undefined
      ? Math.round(stats.bookings * TYPE_SHARE[t])
      : t === type
        ? stats.bookings
        : 0,
  );
  // rounding must not change the total: the difference goes to the biggest group
  const diff = stats.bookings - counts.reduce((a, b) => a + b, 0);
  counts[counts.indexOf(Math.max(...counts))] += diff;

  return order.map((t, i) => ({
    type: t,
    count: counts[i],
    percent: stats.bookings > 0 ? round1((counts[i] / stats.bookings) * 100) : 0,
  }));
}

function paymentMethodShares(stats: Stats): PaymentMethodShare[] {
  const counts = PAYMENT_METHOD_ORDER.map((m) =>
    Math.round(stats.bookings * PAYMENT_METHOD_SHARE[m]),
  );
  // rounding must not change the total: the difference goes to the biggest group
  const diff = stats.bookings - counts.reduce((a, b) => a + b, 0);
  if (counts.length) counts[counts.indexOf(Math.max(...counts))] += diff;

  const revenues = PAYMENT_METHOD_ORDER.map((m) =>
    Math.round(stats.revenue * PAYMENT_METHOD_SHARE[m] * 100) / 100,
  );
  const revenueDiff = Math.round((stats.revenue - revenues.reduce((a, b) => a + b, 0)) * 100) / 100;
  if (revenues.length) revenues[revenues.indexOf(Math.max(...revenues))] += revenueDiff;

  return PAYMENT_METHOD_ORDER.map((method, i) => ({
    method,
    revenue: revenues[i],
    bookingsCount: counts[i],
    percent: stats.bookings > 0 ? round1((counts[i] / stats.bookings) * 100) : 0,
  }));
}

function mostBooked(db: MockDb, stats: Stats): MostBookedItem[] {
  if (stats.bookings === 0) return [];

  const lines: Array<Omit<MostBookedItem, "count">> = [
    ...db.services.slice(0, 3).map((s) => ({
      itemType: ReportItemType.Service,
      id: s.id,
      nameAr: s.nameAr,
      nameEn: s.nameEn,
    })),
    ...db.packages.slice(0, 2).map((p) => ({
      itemType: ReportItemType.Package,
      id: p.id,
      nameAr: p.nameAr,
      nameEn: p.nameEn,
    })),
    ...db.offers.slice(0, 1).map((o) => ({
      itemType: ReportItemType.Offer,
      id: o.id,
      nameAr: o.nameAr,
      nameEn: o.nameEn,
    })),
  ];
  const weights = [0.3, 0.27, 0.18, 0.12, 0.08, 0.05];

  return lines
    .map((line, i) => ({ ...line, count: Math.round(stats.bookings * weights[i]) }))
    .sort((a, b) => b.count - a.count);
}

function peakHours(stats: Stats): PeakHours {
  const factorSum = OPEN_DAYS.reduce((sum, d) => sum + WEEKDAY_FACTOR[d], 0);
  const weightSum = HOUR_WEIGHT.reduce((a, b) => a + b, 0);

  const days = OPEN_DAYS.map((dayOfWeek) => {
    const dayTotal = (stats.bookings * WEEKDAY_FACTOR[dayOfWeek]) / factorSum;
    return { dayOfWeek, counts: HOUR_WEIGHT.map((w) => Math.round((dayTotal * w) / weightSum)) };
  });

  const all = days.flatMap((d) => d.counts);
  const maxCount = Math.max(0, ...all);
  if (maxCount === 0) {
    return {
      hours: HOURS,
      days,
      maxCount: 0,
      busiestDay: null,
      peakFromHour: null,
      peakToHour: null,
    };
  }

  // the busiest two consecutive hours, over every day
  let best = 0;
  let bestSum = -1;
  for (let i = 0; i < HOURS.length - 1; i++) {
    const sum = days.reduce((t, d) => t + d.counts[i] + d.counts[i + 1], 0);
    if (sum > bestSum) {
      bestSum = sum;
      best = i;
    }
  }
  const busiest = days.reduce((a, b) =>
    b.counts.reduce((x, y) => x + y, 0) > a.counts.reduce((x, y) => x + y, 0) ? b : a,
  );

  return {
    hours: HOURS,
    days,
    maxCount,
    busiestDay: busiest.dayOfWeek,
    peakFromHour: HOURS[best],
    peakToHour: HOURS[best] + 2,
  };
}

function branchRows(
  db: MockDb,
  range: ReportPeriodRange,
  type: BookingType | undefined,
): BranchComparisonRow[] {
  return db.branches
    .filter((b) => b.isVisible)
    .map((b) => {
      const s = statsOf(db, [b.id], range, type);
      const enough = s.bookings >= MIN_BOOKINGS_FOR_RATES;
      return {
        branchId: b.id,
        nameAr: b.nameAr,
        nameEn: b.nameEn,
        revenue: s.revenue,
        bookingsCount: s.bookings,
        missedRate: enough ? s.missedRate : null,
        averageRating: enough ? s.rating : null,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
}

/** GET /reports → data, for a valid query (a known branch, a valid custom range). */
export function buildMockReport(db: MockDb, q: ReportQuery, today?: string): ReportData {
  const period = resolvePeriod(q.period, q.from, q.to, today);
  const ids = branchIdsOf(db, q.branchId);
  const stats = statsOf(db, ids, period, q.type);
  const previous = statsOf(db, ids, { from: period.previousFrom, to: period.previousTo }, q.type);

  const daily = dailyRevenue(db, ids, period, q.type);
  const days = daysBetween(period.from, period.to) + 1;
  const granularity =
    days > REPORT_DAILY_BARS_MAX_DAYS ? RevenueGranularity.Monthly : RevenueGranularity.Daily;
  const bars = revenueBars(daily, granularity);
  const best = bars.reduce<RevenueBar | null>(
    (a, b) => (b.revenue > (a?.revenue ?? 0) ? b : a),
    null,
  );

  // the two weekdays with the most revenue — for periods of 7 days or more
  const byWeekday = new Map<number, number>();
  for (const [date, revenue] of daily) {
    byWeekday.set(weekdayOf(date), (byWeekday.get(weekdayOf(date)) ?? 0) + revenue);
  }
  const busiestDays =
    days >= 7 && stats.revenue > 0
      ? [...byWeekday]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 2)
          .map(([d]) => d)
      : [];

  const pointsUsed = Math.round(stats.bookings * 20);

  return {
    period,
    summary: {
      revenue: stats.revenue,
      revenueChangePercent:
        previous.revenue > 0
          ? round1(((stats.revenue - previous.revenue) / previous.revenue) * 100)
          : null,
      bookingsCount: stats.bookings,
      completedCount: stats.completed,
      cancelledCount: stats.cancelled,
      noShowCount: stats.noShows,
      missedRate: stats.missedRate,
      missedRateChange:
        stats.missedRate !== null && previous.missedRate !== null
          ? round1(stats.missedRate - previous.missedRate)
          : null,
      penaltiesTotal: stats.penalties,
      pointsUsed,
      pointsDiscount: pointsUsed / 10,
      customersPointsBalance: 61300,
      averageRating: stats.rating,
      reviewsCount: stats.reviews,
    },
    revenue: {
      granularity,
      bars,
      best: best && best.revenue > 0 ? best : null,
      busiestDays,
      closedDays: [FRIDAY],
    },
    bookingTypes: bookingTypeShares(stats, q.type),
    paymentMethods: paymentMethodShares(stats),
    mostBooked: mostBooked(db, stats),
    peakHours: peakHours(stats),
    branches: branchRows(db, period, q.type),
  };
}

/** GET /reports/barbers → data, for a valid query. */
export function buildMockBarberReport(
  db: MockDb,
  q: ReportQuery,
  today?: string,
): BarberReportRow[] {
  const period = resolvePeriod(q.period, q.from, q.to, today);
  const days = daysBetween(period.from, period.to) + 1;

  return db.barbers
    .filter((b) => q.branchId === undefined || b.branchId === q.branchId)
    .map((b) => {
      const weight = b.isActive ? 1 : 0.5;
      const sessions = Math.round(
        (6 + 3 * seeded(b.id, period.from, period.to, q.type)) *
          days *
          weight *
          (q.type === undefined ? 1 : TYPE_SHARE[q.type] * 1.4),
      );
      const noShows = Math.round(sessions * 0.05);
      const reviews = Math.round(sessions * 0.4);
      const homeVisits =
        q.type === BookingType.Home
          ? sessions
          : q.type === undefined && seeded(b.id, "home") > 0.4
            ? Math.round(sessions * 0.18)
            : 0;

      return {
        barberId: b.id,
        fullName: b.fullName,
        imageUrl: b.imageUrl,
        isActive: b.isActive,
        completedSessions: sessions,
        revenue: round10(sessions * 230 + noShows * NO_SHOW_FEE),
        averageRating: reviews > 0 ? round1(4.5 + 0.5 * seeded(b.id, "rating")) : null,
        reviewsCount: reviews,
        noShows,
        homeVisits,
      };
    })
    .filter((r) => r.completedSessions > 0 || r.isActive)
    .sort(
      (a, b) =>
        b.completedSessions - a.completedSessions ||
        b.revenue - a.revenue ||
        a.fullName.localeCompare(b.fullName),
    );
}
