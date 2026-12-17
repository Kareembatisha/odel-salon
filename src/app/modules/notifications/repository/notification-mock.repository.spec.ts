import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../../assets/i18n/en.json";
import { MockDb } from "@core/mock/mock-db";
import { NotificationState } from "../model/notification.model";
import { NotificationMockRepository } from "./notification-mock.repository";

describe("NotificationMockRepository", () => {
  let repo: NotificationMockRepository;
  let db: MockDb;

  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }

  async function failure(obs: Observable<unknown>): Promise<{ status: number }> {
    try {
      await settle(obs);
    } catch (e) {
      return e as { status: number };
    }
    throw new Error("expected the call to fail");
  }

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
    repo = TestBed.inject(NotificationMockRepository);
    db = TestBed.inject(MockDb);
  });

  it("lists every seeded notification, newest first", async () => {
    const res = await settle(repo.getNotifications({ pageNumber: 1, pageSize: 20 }));
    expect(res.status).toBe(true);
    expect(res.data!.length).toBe(db.notifications.length);
    const createdAts = res.data!.map((n) => n.createdAt);
    expect([...createdAts].sort().reverse()).toEqual(createdAts);
  });

  it("filters to one branch, keeping branch-less (support) notifications", async () => {
    const res = await settle(repo.getNotifications({ pageNumber: 1, pageSize: 20, branchId: 1 }));
    expect(res.data!.every((n) => n.branchId === null || n.branchId === 1)).toBe(true);
  });

  it("unreadOnly=true excludes read and resolved rows", async () => {
    const res = await settle(
      repo.getNotifications({ pageNumber: 1, pageSize: 20, unreadOnly: true }),
    );
    expect(res.data!.every((n) => !n.isRead)).toBe(true);
  });

  it("resolved rows are always read, regardless of readByCurrentUser", async () => {
    const resolved = db.notifications.find((n) => n.state === NotificationState.Resolved);
    expect(resolved).toBeTruthy();
    const res = await settle(repo.getNotifications({ pageNumber: 1, pageSize: 100 }));
    const item = res.data!.find((n) => n.id === resolved!.id)!;
    expect(item.isRead).toBe(true);
  });

  it("getUnreadCount matches the list's additionalData.unreadCount", async () => {
    const list = await settle(repo.getNotifications({ pageNumber: 1, pageSize: 100 }));
    const count = await settle(repo.getUnreadCount());
    expect(count.data!.unreadCount).toBe(list.meta!.additionalData!["unreadCount"]);
  });

  it("markAsRead(ids) marks only those read and lowers the unread count", async () => {
    const before = await settle(repo.getUnreadCount());
    const unread = db.notifications.find(
      (n) => n.state !== NotificationState.Resolved && !n.readByCurrentUser,
    )!;

    await settle(repo.markAsRead({ ids: [unread.id] }));

    const after = await settle(repo.getUnreadCount());
    expect(after.data!.unreadCount).toBe(before.data!.unreadCount - 1);
    expect(db.notifications.find((n) => n.id === unread.id)!.readByCurrentUser).toBe(true);
  });

  it("markAsRead 404s when any id doesn't exist", async () => {
    const err = await failure(repo.markAsRead({ ids: [999999] }));
    expect(err.status).toBe(404);
  });

  it("markAsRead with no ids marks everything (in branchId, or every branch) as read", async () => {
    await settle(repo.markAsRead({ branchId: null }));
    const after = await settle(repo.getUnreadCount());
    expect(after.data!.unreadCount).toBe(0);
  });

  it("marking an already-read row again is a harmless 200", async () => {
    const read = db.notifications.find((n) => n.readByCurrentUser)!;
    const res = await settle(repo.markAsRead({ ids: [read.id] }));
    expect(res.status).toBe(true);
  });
});
