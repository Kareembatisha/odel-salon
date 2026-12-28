import { of } from "rxjs";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../../../assets/i18n/en.json";
import { BarberDayStatus, BarberScheduleRow } from "../../model/barber.model";
import { BranchesService } from "../../../branches/service/branches.service";
import { BarberScheduleService } from "../../service/barber-schedule.service";
import { BarbersSchedule } from "./barbers-schedule";

const row = (over: Partial<BarberScheduleRow>): BarberScheduleRow => ({
  barberId: 1,
  fullName: "Ahmed",
  imageUrl: null,
  status: BarberDayStatus.Working,
  windows: [],
  upcomingBookingsCount: 0,
  ...over,
});

describe("BarbersSchedule", () => {
  const service = {
    branchId: signal<number | null>(1),
    loading: signal(false),
    hasError: signal(false),
    branchesLoading: signal(false),
    branches: signal([{ id: 1, nameAr: "الزمالك", nameEn: "Zamalek" }]),
    rows: signal<BarberScheduleRow[]>([]),
    initialize: vi.fn(),
    load: vi.fn(),
    selectBranch: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [BarbersSchedule, TranslateModule.forRoot()],
      providers: [
        { provide: BarberScheduleService, useValue: service },
        { provide: BranchesService, useValue: { getBranch: () => of(null) } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ branchId: "1" }) } },
        },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
  });

  it("shows each barber's status, hours and upcoming bookings, with no buttons but the card", () => {
    service.rows.set([
      row({
        windows: [{ startAt: "2026-12-24T16:00:00", endAt: "2026-12-25T00:00:00" }],
        upcomingBookingsCount: 2,
      }),
      row({ barberId: 2, fullName: "Omar", status: BarberDayStatus.DayOff }),
      row({ barberId: 3, fullName: "Ali", status: BarberDayStatus.OnLeave }),
    ]);
    const fixture = TestBed.createComponent(BarbersSchedule);
    fixture.detectChanges();
    const cards = [...(fixture.nativeElement as HTMLElement).querySelectorAll("button.card")];

    expect(service.initialize).toHaveBeenCalledWith(1);
    expect(cards).toHaveLength(3);
    expect(cards[0].textContent).toContain("Working");
    expect(cards[0].textContent).toContain("4:00 PM – 12:00 AM");
    expect(cards[0].textContent).toContain("2 upcoming bookings");
    expect(cards[1].textContent).toContain("Day off");
    expect(cards[2].textContent).toContain("On leave");
    expect(cards.flatMap((c) => [...c.querySelectorAll("button")])).toHaveLength(0);
  });

  it("says so when the branch has no active barbers", () => {
    service.rows.set([]);
    const fixture = TestBed.createComponent(BarbersSchedule);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      "No active barbers in this branch",
    );
  });
});
