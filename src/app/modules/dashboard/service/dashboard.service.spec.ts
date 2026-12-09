import { TestBed } from "@angular/core/testing";
import { Observable, Subject, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { BookingDetailsService } from "../../bookings/service/booking-details.service";
import { OverviewData } from "../model/overview.model";
import { DASHBOARD_REPOSITORY } from "../repository/dashboard.repository";
import { DashboardService } from "./dashboard.service";
import { OverviewCountersService } from "./overview-counters.service";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});
const overview = (branchId: number) => ({ branch: { id: branchId } }) as unknown as OverviewData;

describe("DashboardService", () => {
  let service: DashboardService;
  let getOverview: ReturnType<typeof vi.fn>;
  let bookings: { start: ReturnType<typeof vi.fn>; complete: ReturnType<typeof vi.fn> };
  let counters: { setBranch: ReturnType<typeof vi.fn>; refresh: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    getOverview = vi.fn((id: number) => of(ok(overview(id))));
    bookings = { start: vi.fn(() => of(true)), complete: vi.fn(() => of(true)) };
    counters = { setBranch: vi.fn(), refresh: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: DASHBOARD_REPOSITORY, useValue: { getOverview } },
        { provide: BookingDetailsService, useValue: bookings },
        { provide: OverviewCountersService, useValue: counters },
      ],
    });
    service = TestBed.inject(DashboardService);
  });

  it("reads the picked branch and tells the sidebar counters which branch it is", () => {
    service.selectBranch(3);

    expect(getOverview).toHaveBeenCalledWith(3);
    expect(service.overview()?.branch.id).toBe(3);
    expect(service.hasError()).toBe(false);
    expect(service.loading()).toBe(false);
    expect(counters.setBranch).toHaveBeenCalledWith(3);
  });

  it("clears the previous branch's picture when another branch is picked", () => {
    service.selectBranch(1);
    const pending = new Subject<ApiResponse<OverviewData>>();
    getOverview.mockReturnValueOnce(pending);

    service.selectBranch(2);
    expect(service.overview()).toBeNull();

    pending.next(ok(overview(2)));
    expect(service.overview()?.branch.id).toBe(2);
  });

  it("drops the answer of a branch that is no longer the picked one", () => {
    const slow = new Subject<ApiResponse<OverviewData>>();
    getOverview.mockReturnValueOnce(slow);
    service.selectBranch(1);
    service.selectBranch(2);

    slow.next(ok(overview(1)));
    expect(service.overview()?.branch.id).toBe(2);
  });

  it("reports an error when nothing could be read", () => {
    getOverview.mockReturnValue(throwError(() => new Error("500")));
    service.selectBranch(1);

    expect(service.hasError()).toBe(true);
    expect(service.overview()).toBeNull();
  });

  it("keeps what is on screen when a refresh fails, and recovers on the next one", () => {
    service.selectBranch(1);
    getOverview.mockReturnValueOnce(throwError(() => new Error("offline")));
    service.reload();

    expect(service.hasError()).toBe(true);
    expect(service.overview()?.branch.id).toBe(1);

    service.reload();
    expect(service.hasError()).toBe(false);
  });

  it("starts a session, then reads the overview and the counters again", () => {
    service.selectBranch(1);
    getOverview.mockClear();

    service.startSession(1310).subscribe();

    expect(bookings.start).toHaveBeenCalledWith(1310);
    expect(getOverview).toHaveBeenCalledTimes(1);
    expect(counters.refresh).toHaveBeenCalled();
    expect(service.busyIds()).toEqual([]);
  });

  it("ends a session, and marks the booking busy while the request runs", () => {
    service.selectBranch(1);
    const pending = new Subject<boolean>();
    bookings.complete.mockReturnValueOnce(pending as Observable<boolean>);

    service.endSession(1301).subscribe();
    expect(service.busyIds()).toEqual([1301]);
    expect(service.actionPending()).toBe(true);

    pending.next(false); // refused (409): the real state is read anyway
    pending.complete();
    expect(service.busyIds()).toEqual([]);
  });
});
