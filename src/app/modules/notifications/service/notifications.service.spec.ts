import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { TranslateModule } from "@ngx-translate/core";
import { Subject, of } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import {
  NotificationCreatedEvent,
  NotificationItem,
  NotificationState,
  NotificationType,
} from "../model/notification.model";
import { NOTIFICATION_REPOSITORY } from "../repository/notification.repository";
import { NOTIFICATION_HUB } from "./notification-hub";
import { NotificationsService } from "./notifications.service";

function item(id: number, over: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id,
    type: NotificationType.PaymentReviewNeeded,
    title: `Title ${id}`,
    body: `Body ${id}`,
    branchId: 1,
    branchNameAr: "الزمالك",
    branchNameEn: "Zamalek",
    bookingId: 401,
    bookingNumber: "BK-401",
    cardPaymentId: null,
    supportMessageId: null,
    state: NotificationState.Open,
    resolvedBy: null,
    isRead: false,
    createdAt: "2026-11-13T10:00:00",
    ...over,
  };
}

function meta(additionalData: Record<string, unknown>): PaginationMeta {
  return {
    currentPage: 1,
    pageSize: 20,
    totalPages: 1,
    totalCount: 1,
    hasPreviousPage: false,
    hasNextPage: false,
    additionalData,
  };
}

describe("NotificationsService", () => {
  let service: NotificationsService;
  let repository: {
    getNotifications: ReturnType<typeof vi.fn>;
    getUnreadCount: ReturnType<typeof vi.fn>;
    markAsRead: ReturnType<typeof vi.fn>;
  };
  let hub: {
    connect: ReturnType<typeof vi.fn>;
    selectBranch: ReturnType<typeof vi.fn>;
    notificationCreated$: Subject<NotificationCreatedEvent>;
    reconnected$: Subject<void>;
  };

  beforeEach(() => {
    repository = {
      getNotifications: vi.fn(),
      getUnreadCount: vi.fn(),
      markAsRead: vi.fn(() =>
        of({ status: true, statusCode: 200, message: "", data: null, meta: null, errors: null }),
      ),
    };
    hub = {
      connect: vi.fn(),
      selectBranch: vi.fn(),
      notificationCreated$: new Subject(),
      reconnected$: new Subject(),
    };

    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: NOTIFICATION_REPOSITORY, useValue: repository },
        { provide: NOTIFICATION_HUB, useValue: hub },
      ],
    });
    service = TestBed.inject(NotificationsService);
  });

  it("reloads the unread count when the live feed comes back", () => {
    repository.getUnreadCount.mockReturnValue(
      of({
        status: true,
        statusCode: 200,
        message: "",
        data: { unreadCount: 1 },
        meta: null,
        errors: null,
      }),
    );
    service.start(1);
    repository.getUnreadCount.mockReturnValue(
      of({
        status: true,
        statusCode: 200,
        message: "",
        data: { unreadCount: 5 },
        meta: null,
        errors: null,
      }),
    );

    hub.reconnected$.next();

    expect(service.unreadCount()).toBe(5);
  });

  it("start() connects the hub and loads the unread count", () => {
    repository.getUnreadCount.mockReturnValue(
      of({
        status: true,
        statusCode: 200,
        message: "",
        data: { unreadCount: 3 },
        meta: null,
        errors: null,
      }),
    );

    service.start(1);

    expect(hub.connect).toHaveBeenCalledWith(1);
    expect(service.unreadCount()).toBe(3);
  });

  it("load() fills items and the unread badge from additionalData", () => {
    const res: ApiResponse<NotificationItem[]> = {
      status: true,
      statusCode: 200,
      message: "",
      data: [item(1)],
      meta: meta({ unreadCount: 1 }),
      errors: null,
    };
    repository.getNotifications.mockReturnValue(of(res));

    service.load();

    expect(service.items().length).toBe(1);
    expect(service.unreadCount()).toBe(1);
  });

  it("markAsRead optimistically marks the item read and lowers the count", () => {
    repository.getNotifications.mockReturnValue(
      of({
        status: true,
        statusCode: 200,
        message: "",
        data: [item(1)],
        meta: meta({ unreadCount: 1 }),
        errors: null,
      }),
    );
    service.load();

    service.markAsRead(1);

    expect(service.items()[0].isRead).toBe(true);
    expect(service.unreadCount()).toBe(0);
    expect(repository.markAsRead).toHaveBeenCalledWith({ ids: [1] });
  });

  it("markAllAsRead clears every item and the badge", () => {
    repository.getNotifications.mockReturnValue(
      of({
        status: true,
        statusCode: 200,
        message: "",
        data: [item(1), item(2)],
        meta: meta({ unreadCount: 2 }),
        errors: null,
      }),
    );
    service.load();

    service.markAllAsRead();

    expect(service.items().every((n) => n.isRead)).toBe(true);
    expect(service.unreadCount()).toBe(0);
  });

  it("a live NotificationCreated push refreshes the unread count", () => {
    repository.getUnreadCount
      .mockReturnValueOnce(
        of({
          status: true,
          statusCode: 200,
          message: "",
          data: { unreadCount: 0 },
          meta: null,
          errors: null,
        }),
      )
      .mockReturnValueOnce(
        of({
          status: true,
          statusCode: 200,
          message: "",
          data: { unreadCount: 1 },
          meta: null,
          errors: null,
        }),
      );
    service.start();

    hub.notificationCreated$.next({
      id: 99,
      type: NotificationType.NewPaymentProof,
      titleAr: "ع",
      titleEn: "New payment proof",
      bodyAr: "ب",
      bodyEn: "body",
      branchId: 1,
      branchNameAr: null,
      branchNameEn: null,
      bookingId: 416,
      bookingNumber: "BK-416",
      cardPaymentId: null,
      supportMessageId: null,
      createdAt: "2026-11-13T10:05:00",
    });

    expect(service.unreadCount()).toBe(1);
  });
});
