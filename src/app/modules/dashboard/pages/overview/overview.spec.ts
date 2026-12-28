import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { of, throwError, Subject } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { LanguageService } from "@core/services/language.service";
import {
  NotificationCreatedEvent,
  NotificationType,
} from "@modules/notifications/model/notification.model";
import { NOTIFICATION_HUB } from "@modules/notifications/service/notification-hub";
import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../../auth/service/auth.service";
import { BookingDetailsService } from "../../../bookings/service/booking-details.service";
import { BranchesService } from "../../../branches/service/branches.service";
import {
  OverviewBarberStatus,
  OverviewBookingStatus,
  OverviewBookingType,
  OverviewChairType,
  OverviewData,
  OverviewHourState,
} from "../../model/overview.model";
import { DASHBOARD_REPOSITORY } from "../../repository/dashboard.repository";
import { OverviewCountersService } from "../../service/overview-counters.service";
import { Overview } from "./overview";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

function data(over: Partial<OverviewData> = {}): OverviewData {
  return {
    branch: { id: 1, nameAr: "نصر", nameEn: "Nasr City" },
    date: "2026-10-18",
    generatedAt: "2026-10-18T19:20:00",
    summary: {
      revenue: 9840,
      revenueLastWeek: 8785,
      lastWeekDate: "2026-10-11",
      revenueChangePercent: 12,
      sessionsCount: 42,
      doneCount: 18,
      inSessionCount: 3,
      leftCount: 19,
      missedCount: 2,
      weekMissedRate: 4.8,
      weekMissedRateChange: 1.1,
      averageRating: 4.8,
      reviewsCount: 312,
    },
    inSession: [
      {
        bookingId: 1301,
        bookingNumber: "OD-001301",
        type: OverviewBookingType.Vip,
        customerName: "Ahmed Hassan",
        barberId: 4,
        barberName: "Karim",
        items: [{ nameAr: "حلاقة", nameEn: "Haircut" }],
        startAt: "2026-10-18T19:00:00",
        startedAt: "2026-10-18T19:02:00",
        expectedEndAt: "2026-10-18T20:05:00",
        homeAddress: null,
      },
    ],
    next: [
      {
        bookingId: 1310,
        bookingNumber: "OD-001310",
        status: OverviewBookingStatus.Confirmed,
        type: OverviewBookingType.Regular,
        customerName: "Mahmoud Ali",
        barberId: 11,
        barberName: "Mostafa",
        items: [{ nameAr: "حلاقة", nameEn: "Haircut" }],
        startAt: "2026-10-18T19:30:00",
        totalPrice: 120,
        pointsUsed: 0,
        isLate: false,
        canStart: true,
        homeAddress: null,
      },
      {
        bookingId: 1314,
        bookingNumber: "OD-001314",
        status: OverviewBookingStatus.Confirmed,
        type: OverviewBookingType.Vip,
        customerName: "Sherif Nabil",
        barberId: 4,
        barberName: "Karim",
        items: [{ nameAr: "باقة", nameEn: "Full Care" }],
        startAt: "2026-10-18T20:20:00",
        totalPrice: 480,
        pointsUsed: 400,
        isLate: false,
        canStart: false,
        homeAddress: null,
      },
    ],
    needsAction: {
      cardRefundIssues: { count: 1, amount: 95 },
      lowRatings: { count: 2, days: 7 },
      homeVisits: { count: 0, next: null },
    },
    chairs: [
      { type: OverviewChairType.Regular, total: 4, busy: 1 },
      { type: OverviewChairType.Vip, total: 2, busy: 1 },
    ],
    barbers: {
      presentCount: 2,
      totalCount: 3,
      items: [
        { barberId: 4, fullName: "Karim", status: OverviewBarberStatus.InSession },
        { barberId: 11, fullName: "Mostafa", status: OverviewBarberStatus.Available },
        { barberId: 14, fullName: "Hassan", status: OverviewBarberStatus.Off },
      ],
    },
    hours: {
      openTime: "10:00:00",
      closeTime: "00:00:00",
      items: [
        { hour: 18, count: 5, state: OverviewHourState.Past },
        { hour: 19, count: 6, state: OverviewHourState.Current },
        { hour: 20, count: 5, state: OverviewHourState.Upcoming },
      ],
      peakHour: 19,
      peakCount: 6,
    },
    ...over,
  };
}

describe("Overview", () => {
  let fixture: ComponentFixture<Overview>;
  let current: OverviewData;
  let granted: string[];
  let getOverview: ReturnType<typeof vi.fn>;
  let branches: Array<{ id: number; nameAr: string; nameEn: string }>;
  let bookings: { start: ReturnType<typeof vi.fn>; complete: ReturnType<typeof vi.fn> };
  let alerts: Subject<NotificationCreatedEvent>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? "";
  const hrefs = (selector: string) =>
    Array.from(el().querySelectorAll<HTMLAnchorElement>(selector)).map((a) =>
      decodeURIComponent(a.getAttribute("href") ?? ""),
    );
  const buttons = (selector: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>(`${selector} app-button button`));
  const confirm = () => buttons('[role="alertdialog"]')[1].click();
  const barberRow = (name: string) =>
    Array.from(el().querySelectorAll<HTMLElement>("li.barber")).find((r) =>
      r.querySelector(".barber__who strong")?.textContent?.includes(name),
    )!;

  async function open() {
    fixture = TestBed.createComponent(Overview);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  // The language is kept in localStorage: never leave Arabic behind for the next test.
  afterEach(() => localStorage.clear());

  beforeEach(() => {
    current = data();
    alerts = new Subject();
    branches = [{ id: 1, nameAr: "نصر", nameEn: "Nasr City" }];
    granted = [
      "Overview.View",
      "Booking.View",
      "Booking.Manage",
      "Review.View",
      "Barber.View",
      "Barber.Schedule",
      "Chair.View",
      "Report.View",
    ];
    getOverview = vi.fn(() => of(ok(current)));
    bookings = { start: vi.fn(() => of(true)), complete: vi.fn(() => of(true)) };

    TestBed.configureTestingModule({
      imports: [Overview, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: DASHBOARD_REPOSITORY, useValue: { getOverview } },
        {
          provide: NOTIFICATION_HUB,
          useValue: { notificationCreated$: alerts, reconnected$: new Subject<void>() },
        },
        { provide: BookingDetailsService, useValue: bookings },
        {
          provide: OverviewCountersService,
          useValue: { setBranch: vi.fn(), refresh: vi.fn() },
        },
        {
          provide: BranchesService,
          useValue: { loadOptions: () => of(branches) },
        },
        { provide: AuthService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
  });

  it("reads the first branch's overview and shows the header from the response", async () => {
    await open();

    expect(getOverview).toHaveBeenCalledWith(1);
    expect(text()).toContain("Updated 7:20 PM");
    expect(text()).toContain("Oct 18, 2026");
    expect(el().querySelector(".hours")?.textContent).toContain(
      "Open today · 10:00 AM to 12:00 AM",
    );
  });

  it("opens on the branch picked last on this device", async () => {
    branches.push({ id: 2, nameAr: "المعادي", nameEn: "Maadi" });
    localStorage.setItem("odl.lastBranchId", "2");
    await open();

    expect(getOverview).toHaveBeenCalledWith(2);
    expect(getOverview).not.toHaveBeenCalledWith(1);
  });

  it("falls back to the first branch when the remembered one is not offered", async () => {
    localStorage.setItem("odl.lastBranchId", "9");
    await open();

    expect(getOverview).toHaveBeenCalledWith(1);
  });

  it("remembers the branch that is picked", async () => {
    branches.push({ id: 2, nameAr: "المعادي", nameEn: "Maadi" });
    await open();
    const select = el().querySelector<HTMLSelectElement>("app-filter-select select")!;
    select.value = "2";
    select.dispatchEvent(new Event("change"));

    expect(localStorage.getItem("odl.lastBranchId")).toBe("2");
  });

  it("says the branch is closed when the response has no working hours", async () => {
    current = data({
      hours: { openTime: null, closeTime: null, items: [], peakHour: null, peakCount: null },
    });
    await open();

    expect(el().querySelector(".hours")?.textContent).toContain("Closed today");
    expect(el().querySelector("app-hours-chart")).toBeNull();
    expect(text()).toContain("No working hours today");
  });

  it("writes every number with the language's digits in Arabic", async () => {
    TestBed.inject(TranslateService).setTranslation("ar", ar);
    TestBed.inject(LanguageService).setLang("ar");
    await open();

    expect(
      Array.from(el().querySelectorAll(".chip__count")).map((c) => c.textContent?.trim()),
    ).toEqual(["١", "٢"]);
    expect(el().querySelector(".hours")?.textContent).toMatch(/[٠-٩]/);
    // No Western digit is left in a number the page formats itself (booking numbers are codes).
    const formatted =
      ".chip__count, .hero__value, .legend strong, .figure__value, .meter__top strong, .col__value, .job__time";
    for (const node of Array.from(el().querySelectorAll(formatted))) {
      expect(node.textContent).not.toMatch(/[0-9]/);
    }
  });

  it("puts what is waiting first, each item opening its page with the filters", async () => {
    await open();

    expect(el().querySelectorAll(".attention .chip")).toHaveLength(2);
    expect(hrefs(".attention a.chip")).toEqual([
      "/main/bookings/card-refunds?branchId=1",
      "/main/reviews?branchId=1&lowRatingOnly=true",
    ]);
    // Failed refunds make that chip the red one.
    expect(el().querySelector(".attention .chip")?.className).toContain("chip--danger");
  });

  it("folds the strip into one calm line when nothing is waiting", async () => {
    current = data({
      needsAction: {
        cardRefundIssues: { count: 0, amount: 0 },
        lowRatings: { count: 0, days: 7 },
        homeVisits: { count: 0, next: null },
      },
    });
    await open();

    expect(text()).toContain("Nothing needs your action right now.");
    expect(el().querySelectorAll(".attention .chip")).toHaveLength(0);
  });

  it("gives each barber one row with their session in progress and next booking", async () => {
    await open();

    const karim = barberRow("Karim");
    expect(karim.textContent).toContain("In session");
    expect(karim.querySelectorAll(".job--live")).toHaveLength(1);
    expect(karim.textContent).toContain("Ahmed Hassan");
    expect(karim.textContent).toContain("Sherif Nabil"); // his next booking, same row
    expect(karim.textContent).toContain("Ends about 8:05 PM");

    const mostafa = barberRow("Mostafa");
    expect(mostafa.textContent).toContain("Available");
    expect(mostafa.querySelectorAll(".job--live")).toHaveLength(0);
    expect(mostafa.textContent).toContain("Mahmoud Ali");
  });

  it("folds an off barber with nothing booked into one line", async () => {
    await open();

    expect(el().querySelectorAll("li.barber")).toHaveLength(2);
    expect(el().querySelector(".off")?.textContent).toContain("Off today: Hassan");
  });

  it("never hides a booking whose barber is missing from the barbers list", async () => {
    current = data();
    current.next = [{ ...current.next[0], bookingId: 1399, barberId: 99, barberName: "Samir" }];
    await open();

    expect(barberRow("Samir").textContent).toContain("Mahmoud Ali");
  });

  it("lets Start session follow canStart, and shows no invented readiness", async () => {
    await open();
    const [ready] = buttons("li.barber:nth-child(2) .job");
    const [, notReady] = [null, buttons("li.barber:nth-child(1) .job:not(.job--live)")[0]];

    expect(ready.disabled).toBe(false);
    expect(notReady.disabled).toBe(true);
    expect(text()).toContain("Ready to start");
    expect(text()).toContain("Opens at 8:05 PM (15 minutes before)");

    ready.click();
    expect(bookings.start).not.toHaveBeenCalled(); // asks first
    fixture.detectChanges();
    confirm();
    expect(bookings.start).toHaveBeenCalledWith(1310);
    expect(getOverview).toHaveBeenCalledTimes(2); // read again after the action
  });

  it("ends a session in progress", async () => {
    await open();
    buttons(".job--live")[0].click();
    fixture.detectChanges();
    expect(bookings.complete).not.toHaveBeenCalled();
    expect(el().querySelector('[role="alertdialog"]')!.textContent).toContain("OD-001301");

    confirm();
    expect(bookings.complete).toHaveBeenCalledWith(1301);
  });

  it("does nothing when the confirmation is dismissed", async () => {
    await open();
    buttons(".job--live")[0].click();
    fixture.detectChanges();
    buttons('[role="alertdialog"]')[0].click();
    fixture.detectChanges();

    expect(el().querySelector('[role="alertdialog"]')).toBeNull();
    expect(bookings.complete).not.toHaveBeenCalled();
  });

  it("says when Start opens for a booking that is only too early", async () => {
    current = data({
      generatedAt: "2026-10-18T19:00:00",
      next: [{ ...data().next[0], startAt: "2026-10-18T19:45:00", canStart: false, isLate: false }],
    });
    await open();

    expect(text()).toContain("Opens at 7:30 PM (15 minutes before)");
  });

  it("reads again on a booking alert of the shown branch only", async () => {
    await open();
    const alert = (branchId: number) =>
      alerts.next({ type: NotificationType.NewBooking, branchId } as NotificationCreatedEvent);

    alert(99);
    expect(getOverview).toHaveBeenCalledTimes(1);
    alert(1);
    expect(getOverview).toHaveBeenCalledTimes(2);
  });

  it("hides Start and End without Booking.Manage", async () => {
    granted = ["Overview.View"];
    await open();

    expect(buttons(".job")).toHaveLength(0);
  });

  it("shows revenue with its change, and no percentage when there was nothing last week", async () => {
    await open();
    expect(el().querySelector(".hero")?.textContent).toContain("9,840");
    expect(el().querySelector(".hero__trend")?.textContent).toContain("+12.0%");
  });

  it("never shows a missing revenue change as 0%", async () => {
    current = data({ summary: { ...data().summary, revenueChangePercent: null } });
    await open();

    const hero = el().querySelector(".hero")?.textContent ?? "";
    expect(hero).not.toContain("%");
    expect(hero).toContain("Nothing last week to compare");
  });

  it("sizes the sessions bar by the response's counts and links done and missed", async () => {
    await open();

    const widths = Array.from(el().querySelectorAll<HTMLElement>(".seg__part")).map((p) =>
      Math.round(parseFloat(p.style.width)),
    );
    expect(widths).toEqual([43, 7, 45, 5]); // 18 / 3 / 19 / 2 of 42, rounded
    expect(el().textContent).toContain("Sessions: 42");
    expect(hrefs("a.legend__item")).toEqual([
      "/main/bookings?branchId=1&tab=1&status=4",
      "/main/bookings?branchId=1&tab=1&status=5",
    ]);
  });

  it("shows a dash, not 0, for a rate or rating the API couldn't work out", async () => {
    current = data({
      summary: {
        ...data().summary,
        weekMissedRate: null,
        weekMissedRateChange: null,
        averageRating: null,
      },
    });
    await open();

    const figures = Array.from(el().querySelectorAll(".figure")).map((f) => f.textContent ?? "");
    expect(figures[0]).toContain("—");
    expect(figures[1]).toContain("—");
    expect(figures[2]).toContain("312");
  });

  it("shows capacity from the response", async () => {
    await open();

    const meters = el().querySelector(".today")?.textContent ?? "";
    expect(meters).toContain("2 / 6"); // chairs busy / total
    expect(meters).toContain("2 / 3"); // barbers present / total
    expect(meters).toContain("Regular chairs");
    expect(meters).toContain("VIP chairs");
    expect(hrefs(".meter a.go")).toEqual([
      "/main/chairs?branchId=1",
      "/main/barbers/schedule?branchId=1",
    ]);
  });

  it("draws the hours it was given as a strip, with the peak", async () => {
    await open();

    expect(el().querySelectorAll("app-hours-chart .col")).toHaveLength(3);
    expect(text()).toContain("Peak: 7 PM (6)");
  });

  it("links nothing the user may not open", async () => {
    granted = ["Overview.View"];
    await open();

    expect(
      el().querySelectorAll("a.chip, a.go, a.figure, a.legend__item, a.job__link"),
    ).toHaveLength(0);
  });

  it("shows how a failed first read can be retried", async () => {
    getOverview.mockReturnValue(throwError(() => new Error("500")));
    await open();

    expect(el().querySelector("app-failed-state")).not.toBeNull();
    expect(el().querySelector(".board")).toBeNull();

    getOverview.mockReturnValue(of(ok(current)));
    el().querySelector<HTMLButtonElement>("app-failed-state button")!.click();
    fixture.detectChanges();
    expect(el().querySelector(".board")).not.toBeNull();
  });
});
