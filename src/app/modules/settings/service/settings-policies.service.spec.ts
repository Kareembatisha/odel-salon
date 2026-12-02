import { TestBed } from "@angular/core/testing";
import { Observable, firstValueFrom, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../auth/service/auth.service";
import { SettingsPolicies } from "../model/settings.model";
import { SETTINGS_REPOSITORY } from "../repository/settings.repository";
import { SettingsPoliciesService } from "./settings-policies.service";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "",
  data,
  meta: null,
  errors: null,
});
const seed = (): SettingsPolicies => ({
  termsAr: "<p>أ</p>",
  termsEn: "<p>T</p>",
  privacyPolicyAr: null,
  privacyPolicyEn: "<p>P</p>",
  updatedAt: "2026-11-26T10:20:00Z",
});

describe("SettingsPoliciesService", () => {
  let service: SettingsPoliciesService;
  let stored: SettingsPolicies;
  let getPolicies: ReturnType<typeof vi.fn>;
  let updatePolicies: ReturnType<typeof vi.fn>;
  let notify: { success: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    stored = seed();
    getPolicies = vi.fn(() => of(ok({ ...stored })));
    // the server cleans what it is sent: here it strips <script> and answers null for a blank editor
    updatePolicies = vi.fn((b: Record<string, string>) => {
      const clean = (h: string) =>
        h.replace(/<[^>]*>/g, "").trim() ? h.replace(/<script>.*?<\/script>/g, "") : null;
      stored = {
        termsAr: clean(b["termsAr"]),
        termsEn: clean(b["termsEn"]),
        privacyPolicyAr: clean(b["privacyPolicyAr"]),
        privacyPolicyEn: clean(b["privacyPolicyEn"]),
        updatedAt: "2026-11-30T10:00:00Z",
      };
      return of(ok(null));
    });
    notify = { success: vi.fn(), warning: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: SETTINGS_REPOSITORY, useValue: { getPolicies, updatePolicies } },
        { provide: NotificationService, useValue: notify },
        {
          provide: AuthService,
          useValue: { hasPermission: (p: string) => p === PERMISSIONS.Setting.Edit },
        },
      ],
    });
    service = TestBed.inject(SettingsPoliciesService);
  });

  const run = (o: Observable<boolean>) => firstValueFrom(o);
  const loaded = async () => {
    await run(service.load());
    return service;
  };

  it("reads the four documents ('not written yet' is an empty editor) and the last save time", async () => {
    expect(service.loadState()).toBe("loading");

    expect(await run(service.load())).toBe(true);

    expect(service.loadState()).toBe("ready");
    expect(service.draft()).toEqual({
      termsEn: "<p>T</p>",
      termsAr: "<p>أ</p>",
      privacyPolicyEn: "<p>P</p>",
      privacyPolicyAr: "",
    });
    expect(service.updatedAt()).toBe("2026-11-26T10:20:00Z");
    expect(service.dirty()).toBe(false);
    expect(service.canEdit()).toBe(true);
  });

  it("fails on an HTTP error or a status:false body, and can be retried", async () => {
    getPolicies.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    expect(await run(service.load())).toBe(false);
    expect(service.loadState()).toBe("failed");

    getPolicies.mockReturnValueOnce(of({ ...ok(null), status: false }));
    expect(await run(service.load())).toBe(false);

    expect(await run(service.load())).toBe(true);
  });

  it("is dirty once a document is edited, and Discard brings the saved text back and redraws the editors", async () => {
    await loaded();
    const before = service.readVersion();

    service.update("termsEn", "<p>New</p>");
    expect(service.dirty()).toBe(true);
    expect(service.readVersion()).toBe(before); // typing never makes the editors redraw

    service.discard();
    expect(service.draft()!.termsEn).toBe("<p>T</p>");
    expect(service.dirty()).toBe(false);
    expect(service.readVersion()).toBe(before + 1);
  });

  it("does not count an untouched empty editor, or an editor emptied the same way, as a change", async () => {
    await loaded();

    service.update("privacyPolicyAr", "<p><br></p>");

    expect(service.dirty()).toBe(false);
  });

  it("saves all four, toasts, and shows what the server kept (it cleans the HTML)", async () => {
    await loaded();
    service.update("termsEn", "<p>Hi</p><script>alert(1)</script>");
    service.update("privacyPolicyAr", "<p>خصوصية</p>");

    expect(await run(service.save())).toBe(true);

    expect(updatePolicies).toHaveBeenCalledWith({
      termsEn: "<p>Hi</p><script>alert(1)</script>",
      termsAr: "<p>أ</p>",
      privacyPolicyEn: "<p>P</p>",
      privacyPolicyAr: "<p>خصوصية</p>",
    });
    expect(notify.success).toHaveBeenCalledWith("SETTINGS.SAVED");
    expect(service.draft()!.termsEn).toBe("<p>Hi</p>"); // the script is gone
    expect(service.updatedAt()).toBe("2026-11-30T10:00:00Z");
    expect(service.dirty()).toBe(false);
    expect(service.saving()).toBe(false);
  });

  it("clears a document emptied on purpose (an empty editor is saved as nothing)", async () => {
    await loaded();
    service.update("termsAr", "<p><br></p>");

    await run(service.save());

    expect(updatePolicies.mock.calls[0][0].termsAr).toBe("");
    expect(service.draft()!.termsAr).toBe("");
  });

  it("sends nothing over 200,000 characters, and says which document", async () => {
    await loaded();
    service.update("termsAr", "x".repeat(200_001));

    expect(await run(service.save())).toBe(false);

    expect(updatePolicies).not.toHaveBeenCalled();
    expect(notify.warning).toHaveBeenCalledWith("SETTINGS.FIX_ERRORS");
    expect(service.errors()["termsAr"]).toEqual({ key: "MAX_LENGTH", params: { max: 200_000 } });
  });

  it("shows the server's 400 under the document it names and clears it when that document is edited", async () => {
    await loaded();
    service.update("termsEn", "<p>x</p>");
    updatePolicies.mockReturnValueOnce(
      throwError(() => ({
        status: 400,
        error: { errors: { termsEn: "Too long", privacyPolicyEn: ["Bad link", "x"] } },
      })),
    );

    expect(await run(service.save())).toBe(false);
    expect(service.errors()["termsEn"]).toEqual({ text: "Too long" });
    expect(service.errors()["privacyPolicyEn"]).toEqual({ text: "Bad link" });
    expect(service.dirty()).toBe(true);

    service.update("termsEn", "<p>y</p>");
    expect(service.errors()["termsEn"]).toBeUndefined();
    expect(service.errors()["privacyPolicyEn"]).toBeDefined();
  });

  it("fails quietly on other errors and keeps the edits", async () => {
    await loaded();
    service.update("termsEn", "<p>x</p>");
    updatePolicies.mockReturnValueOnce(throwError(() => ({ status: 500 })));

    expect(await run(service.save())).toBe(false);

    expect(service.hasErrors()).toBe(false);
    expect(service.dirty()).toBe(true);
    expect(service.saving()).toBe(false);
  });

  it("a save that worked but could not be read back asks to reload, and still counts as saved", async () => {
    await loaded();
    service.update("termsEn", "<p>x</p>");
    getPolicies.mockReturnValueOnce(throwError(() => ({ status: 500 })));

    expect(await run(service.save())).toBe(true);

    expect(service.loadState()).toBe("failed");
  });

  it("ignores Save before the first read", async () => {
    expect(await run(service.save())).toBe(false);
    expect(updatePolicies).not.toHaveBeenCalled();
  });
});
