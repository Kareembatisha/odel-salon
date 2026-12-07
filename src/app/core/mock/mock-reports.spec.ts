import { TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it } from "vitest";

import { BookingType } from "@modules/bookings/model/booking.model";
import { ReportPeriod, ReportQuery, RevenueGranularity } from "@modules/reports/model/report.model";
import { MockDb } from "./mock-db";
import { buildMockBarberReport, buildMockReport, seeded } from "./mock-reports";

const TODAY = "2026-10-18";

describe("mock reports", () => {
  let db: MockDb;
  const report = (q: Partial<ReportQuery> = {}) =>
    buildMockReport(db, { period: ReportPeriod.Last7Days, ...q }, TODAY);

  beforeEach(() => {
    db = TestBed.inject(MockDb);
  });

  it("is deterministic: the same filters always give the same figures", () => {
    expect(report({ branchId: 1 })).toEqual(report({ branchId: 1 }));
    expect(seeded("a", 1)).toBe(seeded("a", 1));
    expect(seeded("a", 1)).not.toBe(seeded("a", 2));
  });

  describe("the period", () => {
    it("covers the last 7 days and the 7 before", () => {
      expect(report().period).toEqual({
        from: "2026-10-12",
        to: "2026-10-18",
        previousFrom: "2026-10-05",
        previousTo: "2026-10-11",
      });
    });

    it("has a bar for every day, closed Fridays included, and the bars add up to the revenue", () => {
      const r = report();
      const fees = r.summary.penaltiesTotal;

      expect(r.revenue.granularity).toBe(RevenueGranularity.Daily);
      expect(r.revenue.bars.map((b) => b.date)).toHaveLength(7);
      const friday = r.revenue.bars.find((b) => b.date === "2026-10-16")!;
      expect(friday).toMatchObject({ revenue: 0, isClosed: true });
      expect(r.revenue.bars.reduce((t, b) => t + b.revenue, 0) + fees).toBe(r.summary.revenue);
      expect(r.revenue.closedDays).toEqual([5]);
    });

    it("draws one bar per month for a period longer than 62 days, on the 1st", () => {
      const r = report({ period: ReportPeriod.ThisYear });

      expect(r.revenue.granularity).toBe(RevenueGranularity.Monthly);
      expect(r.revenue.bars).toHaveLength(10);
      expect(r.revenue.bars.every((b) => b.date.endsWith("-01"))).toBe(true);
    });

    it("a day's revenue is the same in two periods that both contain it", () => {
      const week = report().revenue.bars.find((b) => b.date === "2026-10-15")!;
      const month = report({ period: ReportPeriod.Last30Days }).revenue.bars.find(
        (b) => b.date === "2026-10-15",
      )!;

      expect(week.revenue).toBe(month.revenue);
    });

    it("names the best bar, and the two busiest weekdays for 7 days or more", () => {
      const r = report();

      expect(r.revenue.best?.revenue).toBe(Math.max(...r.revenue.bars.map((b) => b.revenue)));
      expect(r.revenue.busiestDays).toHaveLength(2);
      expect(report({ period: ReportPeriod.Today }).revenue.busiestDays).toEqual([]);
    });
  });

  describe("the summary", () => {
    it("adds up: bookings = completed + cancelled + no-shows; the missed rate follows", () => {
      const s = report().summary;

      expect(s.bookingsCount).toBe(s.completedCount + s.cancelledCount + s.noShowCount);
      expect(s.missedRate).toBe(
        Math.round((s.noShowCount / (s.completedCount + s.noShowCount)) * 1000) / 10,
      );
      expect(s.penaltiesTotal).toBe(s.noShowCount * 40);
      expect(s.pointsDiscount).toBe(s.pointsUsed / 10);
    });

    it("compares with the previous period, and is null where there is nothing to compare", () => {
      const s = report().summary;

      expect(s.revenueChangePercent).not.toBeNull();
      expect(s.missedRateChange).not.toBeNull();
      // a day with no revenue (closed Friday) has no rate
      const friday = buildMockReport(
        db,
        { period: ReportPeriod.Custom, from: "2026-10-16", to: "2026-10-16" },
        TODAY,
      );
      expect(friday.summary).toMatchObject({ revenue: 0, missedRate: null, averageRating: null });
    });

    it("keeps the customers' points balance whatever the filters", () => {
      expect(report({ branchId: 1 }).summary.customersPointsBalance).toBe(
        report({ type: BookingType.Home }).summary.customersPointsBalance,
      );
    });
  });

  describe("filters", () => {
    it("a branch is part of all branches", () => {
      const all = report().summary.revenue;
      const one = report({ branchId: db.branches[0].id }).summary.revenue;

      expect(one).toBeLessThan(all);
      expect(one).toBeGreaterThan(0);
    });

    it("a booking type is part of the total, and puts every booking in its own type", () => {
      const all = report();
      const vip = report({ type: BookingType.Vip });

      expect(vip.summary.revenue).toBeLessThan(all.summary.revenue);
      expect(vip.bookingTypes.map((t) => t.count)).toEqual([0, vip.summary.bookingsCount, 0]);
      expect(vip.bookingTypes.map((t) => t.percent)).toEqual([0, 100, 0]);
    });
  });

  describe("booking types, most booked and peak hours", () => {
    it("has the three types in order, adding up to the bookings", () => {
      const r = report();

      expect(r.bookingTypes.map((t) => t.type)).toEqual([0, 1, 2]);
      expect(r.bookingTypes.reduce((t, x) => t + x.count, 0)).toBe(r.summary.bookingsCount);
    });

    it("lists at most 6 booking lines, most booked first", () => {
      const list = report().mostBooked;

      expect(list.length).toBeLessThanOrEqual(6);
      expect(list.map((m) => m.count)).toEqual([...list.map((m) => m.count)].sort((a, b) => b - a));
    });

    it("has a row per open day (Saturday first, no Friday), a column per hour, and a peak in the evening", () => {
      const p = report().peakHours;

      expect(p.days.map((d) => d.dayOfWeek)).toEqual([6, 0, 1, 2, 3, 4]);
      expect(p.days.every((d) => d.counts.length === p.hours.length)).toBe(true);
      expect(p.maxCount).toBe(Math.max(...p.days.flatMap((d) => d.counts)));
      expect(p.peakFromHour).toBe(19);
      expect(p.peakToHour).toBe(21);
      expect([4, 6]).toContain(p.busiestDay);
    });

    it("has no peak, no busiest day and no mostBooked without bookings", () => {
      const none = buildMockReport(
        db,
        { period: ReportPeriod.Custom, from: "2026-10-16", to: "2026-10-16" },
        TODAY,
      );

      expect(none.peakHours).toMatchObject({
        maxCount: 0,
        busiestDay: null,
        peakFromHour: null,
        peakToHour: null,
      });
      expect(none.mostBooked).toEqual([]);
    });
  });

  describe("the branch comparison", () => {
    it("lists the visible branches, highest revenue first, and ignores the branch filter", () => {
      const all = report().branches;
      const picked = report({ branchId: db.branches[0].id }).branches;

      expect(all.map((b) => b.revenue)).toEqual(
        [...all.map((b) => b.revenue)].sort((a, b) => b - a),
      );
      expect(picked).toEqual(all);
    });

    it("gives no rate or rating to a branch with too few bookings", () => {
      const rows = report({ period: ReportPeriod.Today }).branches;

      for (const b of rows) {
        if (b.bookingsCount < 20) expect([b.missedRate, b.averageRating]).toEqual([null, null]);
      }
    });
  });

  describe("barbers", () => {
    it("lists the barbers of the branch, busiest first, with their figures", () => {
      const branchId = db.barbers[0].branchId;
      const rows = buildMockBarberReport(db, { period: ReportPeriod.Last30Days, branchId }, TODAY);

      expect(rows.length).toBeGreaterThan(0);
      expect(rows.map((r) => r.completedSessions)).toEqual(
        [...rows.map((r) => r.completedSessions)].sort((a, b) => b - a),
      );
      for (const r of rows) {
        expect(db.barbers.find((b) => b.id === r.barberId)?.branchId).toBe(branchId);
        expect(r.averageRating === null).toBe(r.reviewsCount === 0);
      }
    });

    it("covers every branch without a branch, and only home visits for the Home type", () => {
      const all = buildMockBarberReport(db, { period: ReportPeriod.Last30Days }, TODAY);
      const home = buildMockBarberReport(
        db,
        { period: ReportPeriod.Last30Days, type: BookingType.Home },
        TODAY,
      );

      expect(all.length).toBe(db.barbers.length);
      expect(home.every((r) => r.homeVisits === r.completedSessions)).toBe(true);
    });
  });
});
