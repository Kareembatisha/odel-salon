import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MockDb } from "@core/mock/mock-db";
import { AuthService } from "../../auth/service/auth.service";
import { SupportMessageStatus, SupportMessagesQuery } from "../model/support.model";
import { SupportMockRepository } from "./support-mock.repository";

describe("SupportMockRepository", () => {
  let repo: SupportMockRepository;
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
  const list = (q: Partial<SupportMessagesQuery> = {}) =>
    settle(repo.getMessages({ pageNumber: 1, pageSize: 100, ...q }));
  const message = (id: number) => db.supportMessages.find((m) => m.id === id)!;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: AuthService, useValue: { currentUser: () => ({ fullName: "Sara Admin" }) } },
      ],
    });
    repo = TestBed.inject(SupportMockRepository);
    db = TestBed.inject(MockDb);
  });
  afterEach(() => vi.useRealTimers());

  it("lists the messages newest first, with the tab counts", async () => {
    const res = await list();
    const dates = res.data!.map((m) => m.createdAt);

    expect(dates).toEqual([...dates].sort().reverse());
    const meta = res.meta!.additionalData as { newCount: number; handledCount: number };
    expect(meta.newCount + meta.handledCount).toBe(db.supportMessages.length);
    expect(meta.newCount).toBe(
      res.data!.filter((m) => m.status === SupportMessageStatus.New).length,
    );
  });

  it("filters by status, and the counts ignore the status filter", async () => {
    const all = (await list()).meta!.additionalData;
    const res = await list({ status: SupportMessageStatus.Handled });

    expect(res.data!.every((m) => m.status === SupportMessageStatus.Handled)).toBe(true);
    expect(res.meta!.additionalData).toEqual(all);
  });

  it("searches the customer's name, email, phone and the message — and the counts follow the search", async () => {
    const target = db.supportMessages[0];
    const byName = await list({ search: target.customerName.toUpperCase() });
    expect(byName.data!.some((m) => m.id === target.id)).toBe(true);

    const byText = await list({ search: "InstaPay" });
    expect(byText.data!.length).toBeGreaterThan(0);
    expect(byText.data!.every((m) => m.message.includes("InstaPay"))).toBe(true);

    const meta = byText.meta!.additionalData as { newCount: number; handledCount: number };
    expect(meta.newCount + meta.handledCount).toBe(byText.data!.length);
  });

  it("pages the list", async () => {
    const res = await list({ pageSize: 4, pageNumber: 2 });
    expect(res.data).toHaveLength(4);
    expect(res.meta).toMatchObject({ currentPage: 2, pageSize: 4, hasPreviousPage: true });
  });

  it("marks messages handled with the staff name and time, and keeps the first handled data", async () => {
    const fresh = db.supportMessages.find((m) => m.status === SupportMessageStatus.New)!;
    const already = db.supportMessages.find((m) => m.status === SupportMessageStatus.Handled)!;
    const before = { at: already.handledAt, by: already.handledByName };

    await settle(repo.markHandled({ ids: [fresh.id, already.id] }));

    expect(message(fresh.id)).toMatchObject({
      status: SupportMessageStatus.Handled,
      handledByName: "Sara Admin",
    });
    expect(message(fresh.id).handledAt).not.toBeNull();
    expect({ at: message(already.id).handledAt, by: message(already.id).handledByName }).toEqual(
      before,
    );
  });

  it("answers 404 and changes nothing when an id doesn't exist", async () => {
    const fresh = db.supportMessages.find((m) => m.status === SupportMessageStatus.New)!;

    expect((await failure(repo.markHandled({ ids: [fresh.id, 999999] }))).status).toBe(404);
    expect(message(fresh.id).status).toBe(SupportMessageStatus.New);

    const count = db.supportMessages.length;
    expect((await failure(repo.deleteMessages({ ids: [fresh.id, 999999] }))).status).toBe(404);
    expect(db.supportMessages).toHaveLength(count);
  });

  it("deletes messages", async () => {
    const [a, b] = db.supportMessages;
    const count = db.supportMessages.length;

    await settle(repo.deleteMessages({ ids: [a.id, b.id] }));

    expect(db.supportMessages).toHaveLength(count - 2);
    expect(db.supportMessages.some((m) => m.id === a.id || m.id === b.id)).toBe(false);
  });

  it("reads and saves the contact details", async () => {
    const info = (await settle(repo.getInfo())).data!;
    expect(info.phone).toBe("19999");

    await settle(
      repo.updateInfo({
        ...info,
        phone: "16000",
        social: { ...info.social, x: "https://x.com/odel" },
      }),
    );

    const saved = (await settle(repo.getInfo())).data!;
    expect(saved.phone).toBe("16000");
    expect(saved.social.x).toBe("https://x.com/odel");
  });
});
