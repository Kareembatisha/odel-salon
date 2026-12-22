import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Subject, of } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  NotificationItem,
  NotificationState,
  NotificationType,
} from "../../model/notification.model";
import { NOTIFICATION_REPOSITORY } from "../../repository/notification.repository";
import { NOTIFICATION_HUB } from "../../service/notification-hub";
import { NotificationBell } from "./notification-bell";

function item(id: number, isRead = false): NotificationItem {
  return {
    id,
    type: NotificationType.NewBooking,
    title: `Title ${id}`,
    body: `Body ${id}`,
    branchId: 1,
    branchNameAr: null,
    branchNameEn: null,
    bookingId: 401,
    bookingNumber: "BK-401",
    cardPaymentId: null,
    supportMessageId: null,
    state: NotificationState.Open,
    resolvedBy: null,
    isRead,
    createdAt: "2026-11-13T10:00:00",
  };
}

describe("NotificationBell", () => {
  let fixture: ComponentFixture<NotificationBell>;
  let repository: {
    getNotifications: ReturnType<typeof vi.fn>;
    getUnreadCount: ReturnType<typeof vi.fn>;
    markAsRead: ReturnType<typeof vi.fn>;
  };

  const el = () => fixture.nativeElement as HTMLElement;
  const bellButton = () => el().querySelector<HTMLButtonElement>(".bell__btn")!;

  beforeEach(async () => {
    localStorage.clear();
    repository = {
      getNotifications: vi.fn(() =>
        of({
          status: true,
          statusCode: 200,
          message: "",
          data: [item(1, false), item(2, true)],
          meta: {
            currentPage: 1,
            pageSize: 20,
            totalPages: 1,
            totalCount: 2,
            hasPreviousPage: false,
            hasNextPage: false,
            additionalData: { unreadCount: 1 },
          },
          errors: null,
        }),
      ),
      getUnreadCount: vi.fn(() =>
        of({
          status: true,
          statusCode: 200,
          message: "",
          data: { unreadCount: 1 },
          meta: null,
          errors: null,
        }),
      ),
      markAsRead: vi.fn(() =>
        of({ status: true, statusCode: 200, message: "", data: null, meta: null, errors: null }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [NotificationBell, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: NOTIFICATION_REPOSITORY, useValue: repository },
        {
          provide: NOTIFICATION_HUB,
          useValue: {
            connect: vi.fn(),
            selectBranch: vi.fn(),
            notificationCreated$: new Subject(),
            reconnected$: new Subject(),
          },
        },
      ],
    });
    TestBed.inject(TranslateService).use("en");
    fixture = TestBed.createComponent(NotificationBell);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it("shows the unread badge from the unread count", () => {
    expect(el().querySelector(".bell__badge")?.textContent?.trim()).toBe("1");
  });

  it("opens the dropdown and lists the loaded notifications", async () => {
    bellButton().click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el().querySelectorAll(".bell__item").length).toBe(2);
  });

  it("clicking an item marks it read and navigates to its booking", async () => {
    bellButton().click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), "navigateByUrl");
    el().querySelectorAll<HTMLButtonElement>(".bell__item")[0].click();

    expect(repository.markAsRead).toHaveBeenCalledWith({ ids: [1] });
    expect(navigate).toHaveBeenCalledWith("/main/bookings/401");
  });

  it("Escape closes the dropdown", async () => {
    bellButton().click();
    fixture.detectChanges();
    expect(el().querySelector(".bell__panel")).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    fixture.detectChanges();

    expect(el().querySelector(".bell__panel")).toBeFalsy();
  });
});
