import { TestBed } from "@angular/core/testing";
import { Observable, firstValueFrom, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { NotificationService } from "@core/services/notification.service";
import { AuthService } from "../../auth/service/auth.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { SettingsData, UpdateSettingsPayload } from "../model/settings.model";
import { SETTINGS_REPOSITORY } from "../repository/settings.repository";
import { settingsFixture } from "../utils/settings.fixture";
import { SettingsService } from "./settings.service";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "",
  data,
  meta: null,
  errors: null,
});

describe("SettingsService", () => {
  let service: SettingsService;
  let stored: SettingsData;
  let getSettings: ReturnType<typeof vi.fn>;
  let updateSettings: ReturnType<typeof vi.fn>;
  let notify: { success: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    stored = settingsFixture();
    getSettings = vi.fn(() => of(ok({ ...stored })));
    updateSettings = vi.fn((body: UpdateSettingsPayload) => {
      stored = {
        ...stored,
        ...body,
        cancelReasons: body.cancelReasons.map((r, i) => ({ ...r, id: r.id ?? 100 + i })),
        updatedAt: "2026-11-30T10:00:00Z",
      };
      return of(ok(null));
    });
    notify = { success: vi.fn(), warning: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: SETTINGS_REPOSITORY, useValue: { getSettings, updateSettings } },
        { provide: NotificationService, useValue: notify },
        {
          provide: AuthService,
          useValue: { hasPermission: (p: string) => p === PERMISSIONS.Setting.Edit },
        },
      ],
    });
    service = TestBed.inject(SettingsService);
  });

  const loaded = async () => {
    await firstValueFrom(service.load());
    return service;
  };
  const run = (obs: Observable<boolean>) => firstValueFrom(obs);

  describe("load", () => {
    it("starts loading, then holds the settings and an untouched draft", async () => {
      expect(service.loadState()).toBe("loading");

      expect(await run(service.load())).toBe(true);

      expect(service.loadState()).toBe("ready");
      expect(service.draft()!.slotMinutes).toBe(30);
      expect(service.cancellationCutoffMinutes()).toBe(30);
      expect(service.updatedAt()).toBe("2026-11-26T10:15:00Z");
      expect(service.dirty()).toBe(false);
    });

    it("fails on an HTTP error and on a status:false body, and can be retried", async () => {
      getSettings.mockReturnValueOnce(throwError(() => ({ status: 500 })));
      expect(await run(service.load())).toBe(false);
      expect(service.loadState()).toBe("failed");

      getSettings.mockReturnValueOnce(of({ ...ok(null), status: false }));
      expect(await run(service.load())).toBe(false);

      expect(await run(service.load())).toBe(true);
      expect(service.loadState()).toBe("ready");
    });
  });

  it("is editable only with Setting.Edit", () => {
    expect(service.canEdit()).toBe(true);
  });

  describe("editing", () => {
    it("is dirty once a field differs from what is saved, and clean again when it is put back", async () => {
      await loaded();

      service.update({ bufferMinutes: 15 });
      expect(service.dirty()).toBe(true);

      service.update({ bufferMinutes: 0 });
      expect(service.dirty()).toBe(false);
    });

    it("does not touch the saved settings", async () => {
      await loaded();
      service.update({ slotMinutes: 60 });

      expect(service.cancellationCutoffMinutes()).toBe(30);
      service.discard();
      expect(service.draft()!.slotMinutes).toBe(30);
      expect(service.dirty()).toBe(false);
    });

    it("ignores an edit before the first read", () => {
      service.update({ slotMinutes: 60 });

      expect(service.draft()).toBeNull();
    });
  });

  describe("errors", () => {
    it("stay quiet until the first Save attempt, then follow the draft live", async () => {
      await loaded();
      service.update({ minimumNoticeMinutes: 10 });
      expect(service.errors()).toEqual({});

      await run(service.save());
      expect(service.errors()["minimumNoticeMinutes"]).toEqual({
        key: "NOTICE_BELOW_CUTOFF",
        params: { min: 30 },
      });

      service.update({ minimumNoticeMinutes: 45 });
      expect(service.errors()).toEqual({});
    });
  });

  describe("save", () => {
    it("sends the whole page, toasts, and re-reads: new reasons get ids, the badge time moves", async () => {
      await loaded();
      service.update({
        bufferMinutes: 20,
        cancelReasons: [
          ...service.draft()!.cancelReasons,
          { id: null, nameAr: "طارئ", nameEn: "Emergency" },
        ],
      });

      expect(await run(service.save())).toBe(true);

      expect(updateSettings).toHaveBeenCalledTimes(1);
      expect(updateSettings.mock.calls[0][0]).toMatchObject({ bufferMinutes: 20 });
      expect(notify.success).toHaveBeenCalledWith("SETTINGS.SAVED");
      expect(service.updatedAt()).toBe("2026-11-30T10:00:00Z");
      expect(service.draft()!.cancelReasons.at(-1)).toMatchObject({ id: 104, nameEn: "Emergency" });
      expect(service.dirty()).toBe(false);
      expect(service.saving()).toBe(false);
    });

    it("sends nothing when our own check fails, and says so", async () => {
      await loaded();
      service.update({ instaPayEnabled: false, walletsEnabled: false, cardEnabled: false });

      expect(await run(service.save())).toBe(false);

      expect(updateSettings).not.toHaveBeenCalled();
      expect(notify.warning).toHaveBeenCalledWith("SETTINGS.FIX_ERRORS");
      expect(service.errors()["walletsEnabled"]).toEqual({ key: "PAYMENT_REQUIRED" });
      expect(service.hasErrors()).toBe(true);
    });

    it("shows the server's 400 under the field it names, keeps the edits, and clears it on edit", async () => {
      await loaded();
      service.update({ slotMinutes: 45 });
      updateSettings.mockReturnValueOnce(
        throwError(() => ({
          status: 400,
          error: {
            errors: {
              slotMinutes: "Slots must be offered every 15 minutes",
              "cancelReasons[0].nameAr": ["مطلوب", "x"],
            },
          },
        })),
      );

      expect(await run(service.save())).toBe(false);

      expect(service.errors()["slotMinutes"]).toEqual({
        text: "Slots must be offered every 15 minutes",
      });
      expect(service.errors()["cancelReasons[0].nameAr"]).toEqual({ text: "مطلوب" });
      expect(service.draft()!.slotMinutes).toBe(45);
      expect(service.dirty()).toBe(true);

      service.update({ slotMinutes: 30 });
      expect(service.errors()["slotMinutes"]).toBeUndefined();
      expect(service.errors()["cancelReasons[0].nameAr"]).toBeDefined();

      service.update({ cancelReasons: service.draft()!.cancelReasons });
      expect(service.errors()["cancelReasons[0].nameAr"]).toBeUndefined();
    });

    it("clears the payment error on wallets when InstaPay is turned back on", async () => {
      await loaded();
      updateSettings.mockReturnValueOnce(
        throwError(() => ({
          status: 400,
          error: { errors: { walletsEnabled: "At least one payment method must stay enabled" } },
        })),
      );
      await run(service.save());

      service.update({ instaPayEnabled: true });

      expect(service.errors()["walletsEnabled"]).toBeUndefined();
    });

    it("also reads a status:false body's errors", async () => {
      await loaded();
      updateSettings.mockReturnValueOnce(
        of({ ...ok(null), status: false, statusCode: 400, errors: { bufferMinutes: "Too long" } }),
      );

      expect(await run(service.save())).toBe(false);

      expect(service.errors()["bufferMinutes"]).toEqual({ text: "Too long" });
    });

    it("fails quietly on other errors (the interceptor already explained them) and keeps the draft", async () => {
      await loaded();
      service.update({ bufferMinutes: 20 });
      updateSettings.mockReturnValueOnce(throwError(() => ({ status: 500 })));

      expect(await run(service.save())).toBe(false);

      expect(service.hasErrors()).toBe(false);
      expect(service.dirty()).toBe(true);
      expect(notify.success).not.toHaveBeenCalled();
      expect(service.saving()).toBe(false);
    });

    it("a save that worked but could not be re-read asks to reload, and still counts as saved", async () => {
      await loaded();
      service.update({ bufferMinutes: 20 });
      getSettings.mockReturnValueOnce(throwError(() => ({ status: 500 })));

      expect(await run(service.save())).toBe(true);

      expect(notify.success).toHaveBeenCalledWith("SETTINGS.SAVED");
      expect(service.loadState()).toBe("failed");
    });

    it("ignores a second Save while one is running, and before the first read", async () => {
      expect(await run(service.save())).toBe(false);

      await loaded();
      service.update({ bufferMinutes: 20 });
      let release!: () => void;
      updateSettings.mockReturnValueOnce(
        new Observable((s) => {
          release = () => {
            s.next(ok(null));
            s.complete();
          };
        }),
      );
      const first = firstValueFrom(service.save());
      expect(service.saving()).toBe(true);

      expect(await run(service.save())).toBe(false);
      release();
      await first;

      expect(updateSettings).toHaveBeenCalledTimes(1);
    });
  });
});
