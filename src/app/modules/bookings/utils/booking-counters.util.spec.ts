import { describe, expect, it } from "vitest";

import { PaginationMeta } from "@shared/model/api_response.model";
import { readBookingCounters } from "./booking-counters.util";

const meta = (additionalData: Record<string, unknown> | null | undefined): PaginationMeta => ({
  currentPage: 1,
  pageSize: 20,
  totalPages: 1,
  totalCount: 0,
  hasPreviousPage: false,
  hasNextPage: false,
  additionalData,
});

describe("readBookingCounters", () => {
  it("reads the Today badge", () => {
    expect(readBookingCounters(meta({ todayCount: 42 }))).toEqual({ todayCount: 42 });
  });

  it("counts a missing meta, missing data or a missing key as 0", () => {
    const zero = { todayCount: 0 };
    expect(readBookingCounters(null)).toEqual(zero);
    expect(readBookingCounters(undefined)).toEqual(zero);
    expect(readBookingCounters(meta(null))).toEqual(zero);
    expect(readBookingCounters(meta({ todayCount: 5 }))).toEqual({ ...zero, todayCount: 5 });
  });

  it("never lets a non-number reach a badge", () => {
    expect(readBookingCounters(meta({ todayCount: "42" }))).toEqual({ todayCount: 0 });
  });
});
