import { TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { OverviewCounters } from "../model/overview.model";
import { DASHBOARD_REPOSITORY } from "../repository/dashboard.repository";
import { OverviewCountersService } from "./overview-counters.service";

const ok = (data: OverviewCounters): ApiResponse<OverviewCounters> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

describe("OverviewCountersService", () => {
  let getCounters: ReturnType<typeof vi.fn>;
  let service: OverviewCountersService;

  beforeEach(() => {
    vi.useFakeTimers();
    getCounters = vi.fn(() =>
      of(
        ok({
          todayBookingsCount: 42,
          paymentReviewsCount: 5,
          cardRefundIssuesCount: 0,
          lowRatingsCount: 2,
        }),
      ),
    );
    TestBed.configureTestingModule({
      providers: [{ provide: DASHBOARD_REPOSITORY, useValue: { getCounters } }],
    });
    service = TestBed.inject(OverviewCountersService);
  });
  afterEach(() => vi.useRealTimers());

  it("reads the counters once started — for all branches until one is picked", () => {
    expect(service.counters()).toBeNull();
    service.start();
    vi.advanceTimersByTime(0);

    expect(getCounters).toHaveBeenCalledWith(undefined);
    expect(service.counters()).toEqual({
      todayBookingsCount: 42,
      paymentReviewsCount: 5,
      cardRefundIssuesCount: 0,
      lowRatingsCount: 2,
    });
  });

  it("starts only once, then reads again every minute", () => {
    service.start();
    service.start();
    vi.advanceTimersByTime(0);
    expect(getCounters).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60_000);
    expect(getCounters).toHaveBeenCalledTimes(2);
  });

  it("follows the branch it is told and reads at once", () => {
    service.start();
    vi.advanceTimersByTime(0);
    service.setBranch(7);
    service.refresh();

    expect(getCounters).toHaveBeenLastCalledWith(7);
  });

  it("keeps the last numbers when a read fails", () => {
    service.start();
    vi.advanceTimersByTime(0);
    getCounters.mockReturnValueOnce(throwError(() => new Error("offline")));
    vi.advanceTimersByTime(60_000);

    expect(service.counters()?.todayBookingsCount).toBe(42);
  });
});
