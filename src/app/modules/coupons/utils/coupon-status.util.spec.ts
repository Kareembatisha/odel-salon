import { describe, expect, it } from "vitest";

import { CouponStatus } from "../model/coupon.model";
import {
  COUPON_TABS,
  deriveCouponStatus,
  readCouponsSummary,
  statusesForTab,
} from "./coupon-status.util";

const TODAY = "2026-12-03";
const base = {
  startDate: "2026-12-01",
  endDate: null,
  usageLimit: null,
  usedCount: 0,
  stoppedAt: null,
};

describe("deriveCouponStatus", () => {
  it("is Active between the dates, with no end date or limit", () => {
    expect(deriveCouponStatus(base, TODAY)).toBe(CouponStatus.Active);
    expect(deriveCouponStatus({ ...base, startDate: TODAY }, TODAY)).toBe(CouponStatus.Active);
    expect(deriveCouponStatus({ ...base, endDate: TODAY }, TODAY)).toBe(CouponStatus.Active); // inclusive
  });

  it("is Scheduled before the start date", () => {
    expect(deriveCouponStatus({ ...base, startDate: "2026-12-04" }, TODAY)).toBe(
      CouponStatus.Scheduled,
    );
  });

  it("is Ended after the end date", () => {
    expect(deriveCouponStatus({ ...base, endDate: "2026-12-02" }, TODAY)).toBe(CouponStatus.Ended);
  });

  it("is LimitReached once every use is taken", () => {
    expect(deriveCouponStatus({ ...base, usageLimit: 5, usedCount: 4 }, TODAY)).toBe(
      CouponStatus.Active,
    );
    expect(deriveCouponStatus({ ...base, usageLimit: 5, usedCount: 5 }, TODAY)).toBe(
      CouponStatus.LimitReached,
    );
  });

  it("is Stopped whatever the dates say — the stop button always wins", () => {
    const stoppedAt = "2026-12-02T10:00:00Z";
    expect(deriveCouponStatus({ ...base, stoppedAt }, TODAY)).toBe(CouponStatus.Stopped);
    expect(deriveCouponStatus({ ...base, endDate: "2026-11-01", stoppedAt }, TODAY)).toBe(
      CouponStatus.Stopped,
    );
  });

  it("Ended wins over LimitReached", () => {
    expect(
      deriveCouponStatus({ ...base, endDate: "2026-12-02", usageLimit: 1, usedCount: 1 }, TODAY),
    ).toBe(CouponStatus.Ended);
  });
});

describe("statusesForTab", () => {
  it("maps each tab to the contract's statuses; Ended groups Ended and LimitReached", () => {
    expect(statusesForTab("all")).toBeUndefined();
    expect(statusesForTab("active")).toEqual([CouponStatus.Active]);
    expect(statusesForTab("scheduled")).toEqual([CouponStatus.Scheduled]);
    expect(statusesForTab("ended")).toEqual([CouponStatus.Ended, CouponStatus.LimitReached]);
    expect(statusesForTab("stopped")).toEqual([CouponStatus.Stopped]);
  });

  it("has the five tabs in order", () => {
    expect(COUPON_TABS).toEqual(["all", "active", "scheduled", "ended", "stopped"]);
  });
});

describe("readCouponsSummary", () => {
  const meta = (additionalData: Record<string, unknown> | null) => ({ additionalData }) as never;

  it("reads the tab counts from meta.additionalData", () => {
    expect(
      readCouponsSummary(meta({ all: 6, active: 2, scheduled: 1, ended: 2, stopped: 1 })),
    ).toEqual({ all: 6, active: 2, scheduled: 1, ended: 2, stopped: 1 });
  });

  it("turns anything missing or not a number into 0", () => {
    expect(readCouponsSummary(meta({ all: "x", active: null }))).toEqual({
      all: 0,
      active: 0,
      scheduled: 0,
      ended: 0,
      stopped: 0,
    });
    expect(readCouponsSummary(null).all).toBe(0);
    expect(readCouponsSummary(meta(null)).all).toBe(0);
  });
});
