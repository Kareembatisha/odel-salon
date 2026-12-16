import { TestBed } from "@angular/core/testing";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MockDb } from "@core/mock/mock-db";
import { NotificationService } from "@core/services/notification.service";
import { PointsDiscountLimit, SettingsData, UpdateSettingsPayload } from "../model/settings.model";
import { toDraft, toUpdatePayload } from "../utils/settings-payload.util";
import { SettingsMockRepository } from "./settings-mock.repository";

describe("SettingsMockRepository", () => {
  let repo: SettingsMockRepository;
  let db: MockDb;
  let warning: ReturnType<typeof vi.spyOn>;

  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }

  async function failure(
    obs: Observable<unknown>,
  ): Promise<{ status: number; error: { errors: Record<string, string> } }> {
    try {
      await settle(obs);
    } catch (e) {
      return e as { status: number; error: { errors: Record<string, string> } };
    }
    throw new Error("expected the call to fail");
  }

  const read = async (): Promise<SettingsData> => (await settle(repo.getSettings())).data!;

  /** The page as it stands, edited, ready to send. */
  const draft = async (edit: (d: UpdateSettingsPayload) => void = () => undefined) => {
    const d = toUpdatePayload(toDraft(await read()));
    edit(d);
    return d;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T10:00:00Z"));
    TestBed.configureTestingModule({});
    repo = TestBed.inject(SettingsMockRepository);
    db = TestBed.inject(MockDb);
    warning = vi.spyOn(TestBed.inject(NotificationService), "warning");
  });

  afterEach(() => vi.useRealTimers());

  describe("getSettings", () => {
    it("serves the salon-wide settings, with the cancellation cutoff and the last save", async () => {
      const s = await read();

      expect(s.bookingWindowDays).toBe(1);
      expect(s.cancellationCutoffMinutes).toBe(30);
      expect(s.cancelReasons.map((r) => r.nameEn)).toEqual([
        "Change of plans",
        "Booked by mistake",
        "Want another time",
        "Other",
      ]);
      expect(s.updatedAt).toBe("2026-11-26T10:15:00Z");
    });

    it("hands out copies, so a caller can't change the stored settings", async () => {
      const s = await read();
      s.cancelReasons[0].nameEn = "Changed";
      s.slotMinutes = 99;

      expect(db.settings.cancelReasons[0].nameEn).toBe("Change of plans");
      expect(db.settings.slotMinutes).toBe(30);
    });
  });

  describe("updateSettings", () => {
    it("saves every field and stamps the time (the 'All saved' badge)", async () => {
      const body = await draft((d) => {
        d.bufferMinutes = 20;
        d.pointsEnabled = false;
        d.minimumNoticeMinutes = 90;
      });
      const savedAt = new Date().toISOString(); // the mock stamps the clock at the call
      const res = await settle(repo.updateSettings(body));

      expect(res).toMatchObject({
        status: true,
        message: "Settings Updated Successfully",
        data: null,
      });
      const s = await read();
      expect(s).toMatchObject({
        bufferMinutes: 20,
        pointsEnabled: false,
        minimumNoticeMinutes: 90,
      });
      expect(s.updatedAt).toBe(savedAt);
    });

    it("never changes the read-only cancellation cutoff", async () => {
      const body = await draft();
      (body as unknown as Record<string, number>)["cancellationCutoffMinutes"] = 5;

      await settle(repo.updateSettings(body));

      expect((await read()).cancellationCutoffMinutes).toBe(30);
    });

    it("keeps reasons by id, adds new ones with the next id and deletes the ones left out", async () => {
      await settle(
        repo.updateSettings(
          await draft((d) => {
            d.cancelReasons = [
              d.cancelReasons[0],
              d.cancelReasons[1],
              { id: null, nameAr: "طارئ", nameEn: "Emergency" },
            ];
          }),
        ),
      );

      expect((await read()).cancelReasons).toEqual([
        { id: 1, nameAr: "تغيير في الخطط", nameEn: "Change of plans" },
        { id: 2, nameAr: "حجزت بالخطأ", nameEn: "Booked by mistake" },
        { id: 5, nameAr: "طارئ", nameEn: "Emergency" },
      ]);
    });

    it("uses the list order as the display order", async () => {
      await settle(repo.updateSettings(await draft((d) => d.cancelReasons.reverse())));

      expect((await read()).cancelReasons.map((r) => r.id)).toEqual([4, 3, 2, 1]);
    });

    it("never reuses the id of a deleted reason", async () => {
      await settle(
        repo.updateSettings(
          await draft((d) => {
            d.cancelReasons = [{ id: null, nameAr: "أ", nameEn: "A" }];
          }),
        ),
      );
      await settle(
        repo.updateSettings(
          await draft((d) => {
            d.cancelReasons.push({ id: null, nameAr: "ب", nameEn: "B" });
          }),
        ),
      );

      expect((await read()).cancelReasons.map((r) => r.id)).toEqual([5, 6]);
    });

    it("drops the discount value when there is no limit", async () => {
      await settle(
        repo.updateSettings(
          await draft((d) => {
            d.pointsDiscountLimit = PointsDiscountLimit.None;
            d.pointsDiscountLimitValue = 50;
          }),
        ),
      );

      expect((await read()).pointsDiscountLimitValue).toBeNull();
    });

    describe("400 — errors keyed by field name, in the shape the interceptor reads", () => {
      it("minimum notice below the cancellation cutoff", async () => {
        const e = await failure(
          repo.updateSettings(await draft((d) => (d.minimumNoticeMinutes = 10))),
        );

        expect(e.status).toBe(400);
        expect(e.error.errors["minimumNoticeMinutes"]).toBe(
          "Minimum notice can't be shorter than the customer cancellation time",
        );
      });

      it("both payment methods off → error on walletsEnabled", async () => {
        const e = await failure(
          repo.updateSettings(
            await draft((d) => {
              d.instaPayEnabled = false;
              d.walletsEnabled = false;
              d.cardEnabled = false;
            }),
          ),
        );

        expect(Object.keys(e.error.errors)).toEqual(["walletsEnabled"]);
      });

      it("a window other than 1 day", async () => {
        const e = await failure(repo.updateSettings(await draft((d) => (d.bookingWindowDays = 7))));

        expect(Object.keys(e.error.errors)).toEqual(["bookingWindowDays"]);
      });

      it("per-item reason errors, and duplicate names on cancelReasons", async () => {
        const e = await failure(
          repo.updateSettings(
            await draft((d) => {
              d.cancelReasons = [
                { id: null, nameAr: "", nameEn: "A" },
                { id: null, nameAr: "ب", nameEn: "A" },
              ];
            }),
          ),
        );

        expect(e.error.errors["cancelReasons[0].nameAr"]).toBeDefined();
        const dup = await failure(
          repo.updateSettings(
            await draft((d) => {
              d.cancelReasons = [
                { id: null, nameAr: "أ", nameEn: "Same" },
                { id: null, nameAr: "ب", nameEn: " same " },
              ];
            }),
          ),
        );
        expect(dup.error.errors["cancelReasons"]).toBeDefined();
      });

      it("a reason id that doesn't exist", async () => {
        const e = await failure(
          repo.updateSettings(
            await draft((d) => {
              d.cancelReasons.push({ id: 999, nameAr: "؟", nameEn: "Ghost" });
            }),
          ),
        );

        expect(Object.keys(e.error.errors)).toEqual(["cancelReasons"]);
      });

      it("reports several fields at once, toasts once and saves nothing", async () => {
        const before = await read();
        const e = await failure(
          repo.updateSettings(
            await draft((d) => {
              d.slotMinutes = 1;
              d.noShowFeePercent = 500;
            }),
          ),
        );

        expect(Object.keys(e.error.errors).sort()).toEqual(["noShowFeePercent", "slotMinutes"]);
        expect(warning).toHaveBeenCalledTimes(1);
        expect(await read()).toEqual(before);
      });
    });
  });

  describe("policies", () => {
    const all = (over: Partial<Record<string, string | null>> = {}) => ({
      termsAr: "<p>أ</p>",
      termsEn: "<p>T</p>",
      privacyPolicyAr: "<p>خ</p>",
      privacyPolicyEn: "<p>P</p>",
      ...over,
    });
    const readPolicies = async () => (await settle(repo.getPolicies())).data!;

    it("serves the policies, null = not written yet", async () => {
      const p = await readPolicies();

      expect(p.termsEn).toContain("Terms &amp; Conditions");
      expect(p.privacyPolicyAr).toBeNull();
      expect(p.updatedAt).toBe("2026-11-26T10:20:00Z");
    });

    it("saves all four and stamps the time on both policies and settings", async () => {
      await settle(repo.updatePolicies(all()));

      expect(await readPolicies()).toMatchObject({
        termsEn: "<p>T</p>",
        privacyPolicyAr: "<p>خ</p>",
        updatedAt: "2026-11-30T10:00:00.000Z",
      });
      expect((await read()).updatedAt).toBe("2026-11-30T10:00:00.000Z");
    });

    it("clears a field sent empty or null, and an editor left empty is saved as null", async () => {
      await settle(
        repo.updatePolicies(
          all({
            termsAr: "",
            termsEn: null,
            privacyPolicyAr: "<p><br></p>",
            privacyPolicyEn: "<p>&nbsp;</p>",
          }),
        ),
      );

      expect(await readPolicies()).toMatchObject({
        termsAr: null,
        termsEn: null,
        privacyPolicyAr: null,
        privacyPolicyEn: null,
      });
    });

    it("cleans the HTML on save: scripts and event attributes go, formatting stays", async () => {
      await settle(
        repo.updatePolicies(
          all({
            termsEn:
              '<h2>Terms</h2><script>alert(1)</script><p onclick="x()">Hi <b>there</b></p><a href="javascript:alert(1)">bad</a>',
          }),
        ),
      );

      const saved = (await readPolicies()).termsEn!;
      expect(saved).toContain("<h2>Terms</h2>");
      expect(saved).toContain("<b>there</b>");
      expect(saved).not.toContain("script");
      expect(saved).not.toContain("onclick");
      expect(saved).not.toContain("javascript:");
    });

    it("400 on the field that is over 200,000 characters", async () => {
      const e = await failure(
        repo.updatePolicies(all({ termsAr: "<p>" + "x".repeat(200_001) + "</p>" })),
      );

      expect(e.status).toBe(400);
      expect(Object.keys(e.error.errors)).toEqual(["termsAr"]);
    });
  });
});
