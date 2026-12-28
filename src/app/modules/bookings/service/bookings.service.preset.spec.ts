import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { BARBER_REPOSITORY } from "../../barbers/repository/barber.repository";
import { BranchesService } from "../../branches/service/branches.service";
import { BookingStatus, BookingTab, BookingType } from "../model/booking.model";
import { BOOKING_REPOSITORY } from "../repository/booking.repository";
import { OverviewCountersService } from "../../dashboard/service/overview-counters.service";
import { BookingsService } from "./bookings.service";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

describe("BookingsService — presets from a link", () => {
  let service: BookingsService;
  let getBookings: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.removeItem("odl.lastBranchId");
    getBookings = vi.fn(() => of(ok([])));
    TestBed.configureTestingModule({
      providers: [
        { provide: BOOKING_REPOSITORY, useValue: { getBookings } },
        { provide: OverviewCountersService, useValue: { setBranch: vi.fn() } },
        { provide: BARBER_REPOSITORY, useValue: { getBarbers: () => of(ok([])) } },
        {
          provide: BranchesService,
          useValue: { loadOptions: () => of([{ id: 1 }, { id: 2 }, { id: 3 }]) },
        },
      ],
    });
    service = TestBed.inject(BookingsService);
  });

  it("opens on the asked branch, tab and filters", () => {
    service.initialize(undefined, undefined, {
      branchId: 2,
      tab: BookingTab.Today,
      statuses: [BookingStatus.Completed],
      type: BookingType.Home,
    });

    expect(getBookings).toHaveBeenLastCalledWith(
      expect.objectContaining({
        branchId: 2,
        tab: BookingTab.Today,
        statuses: [BookingStatus.Completed],
        type: BookingType.Home,
        pageNumber: 1,
      }),
    );
    expect(service.branchId()).toBe(2);
  });

  it("ignores a branch that doesn't exist and falls back to the first", () => {
    service.initialize(undefined, undefined, { branchId: 99 });

    expect(service.branchId()).toBe(1);
  });

  it("opens plain again on the next visit (the preset is not remembered)", () => {
    service.initialize(undefined, undefined, { branchId: 3, tab: BookingTab.Today });
    service.initialize();

    expect(getBookings).toHaveBeenLastCalledWith(
      expect.objectContaining({ branchId: 3, tab: BookingTab.All }),
    );
  });
});
