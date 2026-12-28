import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../../../assets/i18n/en.json";
import { AuthService } from "../../../auth/service/auth.service";
import { BranchesService } from "../../../branches/service/branches.service";
import { BarberScheduleService } from "../../service/barber-schedule.service";
import { defaultWeek } from "../../utils/barber-schedule.util";
import { BarberSchedulePanel } from "./barber-schedule-panel";

const leave = {
  id: 31,
  fromDate: "2027-01-05",
  toDate: "2027-01-11",
  startTime: null,
  endTime: null,
  reason: "Travel",
  createdAt: "",
};

describe("BarberSchedulePanel", () => {
  const service = {
    getBarber: vi.fn(),
    getTimeOff: vi.fn(),
    setWorkingHours: vi.fn(),
    createTimeOff: vi.fn(),
    deleteTimeOff: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    service.getBarber.mockReturnValue(of({ id: 7, branchId: 1, workingHours: defaultWeek() }));
    service.getTimeOff.mockReturnValue(of([leave]));
    service.createTimeOff.mockReturnValue(of(true));
    service.deleteTimeOff.mockReturnValue(of(true));
    TestBed.configureTestingModule({
      imports: [BarberSchedulePanel, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: BarberScheduleService, useValue: service },
        { provide: BranchesService, useValue: { getBranch: () => of(null) } },
        { provide: AuthService, useValue: { hasPermission: () => true } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
  });

  function open() {
    const fixture = TestBed.createComponent(BarberSchedulePanel);
    fixture.componentRef.setInput("barberId", 7);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string): HTMLButtonElement =>
      [...el.querySelectorAll("button")].find((b) => b.textContent!.trim() === label)!;
    const click = (label: string): void => {
      button(label).click();
      fixture.detectChanges();
    };
    return { fixture, el, click, button };
  }

  it("lists the leave with its reason, and the seven days", () => {
    const { el } = open();

    expect(el.textContent).toContain("Travel");
    expect(el.querySelectorAll(".week__day")).toHaveLength(7);
    expect(el.textContent).not.toContain("Save working days");
  });

  it("asks when before saving a leave", () => {
    const { el, click } = open();
    click("Add leave");
    click("Save leave");

    expect(el.textContent).toContain("Choose when the leave is.");
    expect(service.createTimeOff).not.toHaveBeenCalled();
  });

  it("saves today's leave as the same date twice, without times", () => {
    const { click } = open();
    click("Add leave");
    click("Today");
    click("Save leave");

    const [id, payload] = service.createTimeOff.mock.calls[0];
    expect(id).toBe(7);
    expect(payload.fromDate).toBe(payload.toDate);
    expect(payload).toMatchObject({ startTime: null, endTime: null, reason: null });
  });

  it("shows the server's refusal with a link to the barber's bookings", () => {
    service.createTimeOff.mockReturnValue(
      throwError(() => ({ status: 409, error: { message: "Ahmed has 2 bookings." } })),
    );
    const { el, click } = open();
    click("Add leave");
    click("Tomorrow");
    click("Save leave");

    expect(el.querySelector('[role="alert"]')!.textContent).toContain("Ahmed has 2 bookings.");
    expect(el.querySelector('[role="alert"] a')!.getAttribute("href")).toBe(
      "/main/bookings?branchId=1&barberId=7",
    );
  });

  it("never reads a failed leave list as \"no leave\"", () => {
    service.getTimeOff.mockReturnValue(of(null));
    const { el } = open();

    expect(el.textContent).toContain("Couldn’t load the leave list.");
    expect(el.textContent).not.toContain("No current or upcoming leave.");
  });

  it("removes a deleted leave", () => {
    const { el, fixture } = open();
    el.querySelector<HTMLButtonElement>(".sp__leave button")!.click();
    fixture.detectChanges();
    expect(service.deleteTimeOff).not.toHaveBeenCalled(); // asks first
    el.querySelectorAll<HTMLButtonElement>("app-confirm-modal app-button button")[1].click();
    fixture.detectChanges();

    expect(service.deleteTimeOff).toHaveBeenCalledWith(31);
    expect(el.textContent).toContain("No current or upcoming leave.");
  });

  it("offers Save once a day changes, and sends the whole week", () => {
    service.setWorkingHours.mockReturnValue(of(true));
    const { el, fixture, click } = open();
    const select = el.querySelector<HTMLSelectElement>(".week__day select")!;
    select.value = "off";
    select.dispatchEvent(new Event("change"));
    fixture.detectChanges();
    click("Save working days");

    const [, days] = service.setWorkingHours.mock.calls[0];
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ dayOfWeek: 6, isWorking: false });
  });
});
