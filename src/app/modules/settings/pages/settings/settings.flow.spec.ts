import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import type Quill from "quill";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { PERMISSIONS } from "@core/auth/permissions";
import { MockDb } from "@core/mock/mock-db";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { RichTextEditorComponent } from "@shared/components/rich-text-editor/rich-text-editor.component";
import { AuthService } from "../../../auth/service/auth.service";
import { SettingsMockRepository } from "../../repository/settings-mock.repository";
import { SETTINGS_REPOSITORY } from "../../repository/settings.repository";
import { SettingsPage } from "./settings";

/**
 * The whole Save flow with nothing faked but the user: the real page, cards, service and the mock
 * server (the one dev mode runs on) — type, click Save, read what the "server" now holds.
 */
describe("Settings — Save flow, end to end", () => {
  let fixture: ComponentFixture<SettingsPage>;
  let db: MockDb;
  let notify: { success: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };

  const el = () => fixture.nativeElement as HTMLElement;
  const q = (s: string) => el().querySelector<HTMLElement>(s);
  const input = (label: string) =>
    Array.from(el().querySelectorAll<HTMLInputElement>("input.fli__input")).find(
      (i) => i.getAttribute("aria-label") === label,
    )!;
  const button = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent?.trim() === label,
    )!;
  const segment = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>("[role=radio]")).find(
      (b) => b.textContent?.trim() === label,
    )!;

  /** Lets the mock server answer (it delays like a network) and the page redraw. */
  const flush = async () => {
    await vi.advanceTimersByTimeAsync(1000);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = async (label: string, text: string) => {
    const box = input(label);
    box.value = text;
    box.dispatchEvent(new Event("input"));
    await flush();
  };
  const badge = () => q(".save-state")?.textContent?.trim();

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T10:00:00Z"));
    Element.prototype.scrollIntoView = () => undefined;
    const rect = {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      toJSON: () => ({}),
    };
    Range.prototype.getBoundingClientRect = () => rect as DOMRect;
    Range.prototype.getClientRects = () =>
      ({
        length: 0,
        item: () => null,
        [Symbol.iterator]: [][Symbol.iterator],
      }) as unknown as DOMRectList;
    notify = { success: vi.fn(), warning: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SettingsPage, TranslateModule.forRoot()],
      providers: [
        { provide: SETTINGS_REPOSITORY, useClass: SettingsMockRepository },
        {
          provide: AuthService,
          useValue: {
            hasPermission: (p: string) =>
              [PERMISSIONS.Setting.View, PERMISSIONS.Setting.Edit].includes(p as never),
          },
        },
        { provide: NotificationService, useValue: notify },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.setTranslation("ar", ar);
    TestBed.inject(LanguageService).setLang("en");
    db = TestBed.inject(MockDb);

    fixture = TestBed.createComponent(SettingsPage);
    fixture.detectChanges();
    await flush();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.removeItem("odl_lang");
    document.documentElement.setAttribute("lang", "en");
    document.documentElement.setAttribute("dir", "ltr");
  });

  it("opens with what the server holds, saved and clean", () => {
    expect(input("Minimum notice").value).toBe("60");
    expect(input("Buffer after each session").value).toBe("15");
    expect(input("Penalty after booking time").value).toBe("20");
    expect(badge()).toBe("All saved");
    expect(button("Save settings").disabled).toBe(true);
  });

  it("saves edits from several cards in one call, and the server then holds them", async () => {
    await type("Buffer after each session", "25");
    await type("Penalty after booking time", "30");
    segment("1 day before").click();
    await flush();
    expect(badge()).toBe("Unsaved changes");
    expect(db.settings.bufferMinutes).toBe(15); // nothing sent yet

    button("Save settings").click();
    await flush();

    expect(db.settings).toMatchObject({
      bufferMinutes: 25,
      noShowFeePercent: 30,
      reminderMinutesBefore: 1440,
    });
    expect(notify.success).toHaveBeenCalledWith("SETTINGS.SAVED");
    expect(badge()).toBe("All saved");
    expect(button("Save settings").disabled).toBe(true);
    expect(input("Buffer after each session").value).toBe("25");
    expect(q(".save-state")?.getAttribute("title")).toBe("Last saved Nov 30, 12:00 PM");
  });

  it("adds a cancel reason: it has no id until saved, then the server gives it one", async () => {
    button("Add reason").click();
    await flush();
    const typeName = async (label: string, text: string) => {
      const box = input(label);
      box.value = text;
      box.dispatchEvent(new Event("input"));
      await flush();
    };
    await typeName("Reason in English", "Emergency");
    await typeName("Reason in Arabic", "طارئ");
    button("Done").click();
    await flush();
    expect(
      Array.from(el().querySelectorAll(".chip__name")).map((c) => c.textContent?.trim()),
    ).toContain("Emergency");
    expect(db.settings.cancelReasons).toHaveLength(4);

    button("Save settings").click();
    await flush();

    expect(db.settings.cancelReasons.at(-1)).toMatchObject({
      id: 5,
      nameEn: "Emergency",
      nameAr: "طارئ",
    });
    expect(badge()).toBe("All saved");
    expect(
      Array.from(el().querySelectorAll(".chip__name"))
        .map((c) => c.textContent?.trim())
        .at(-1),
    ).toBe("Emergency");
  });

  it("removes a reason and the server deletes it", async () => {
    el().querySelectorAll<HTMLButtonElement>(".chip__remove")[3].click(); // "Other"
    await flush();

    button("Save settings").click();
    await flush();

    expect(db.settings.cancelReasons.map((r) => r.nameEn)).toEqual([
      "Change of plans",
      "Booked by mistake",
      "Want another time",
    ]);
  });

  it("stops a bad value before it reaches the server, shows why, and keeps the edit", async () => {
    await type("Minimum notice", "10"); // below the 30-minute customer cancellation time
    button("Save settings").click();
    await flush();

    expect(db.settings.minimumNoticeMinutes).toBe(60);
    expect(q(".fli--error")?.textContent).toContain(
      "Can’t be shorter than the customer cancellation time (30 min)",
    );
    expect(document.activeElement).toBe(input("Minimum notice"));
    expect(badge()).toBe("Unsaved changes");

    await type("Minimum notice", "45"); // fixing it clears the message at once
    expect(q(".fli--error")).toBeNull();
    button("Save settings").click();
    await flush();
    expect(db.settings.minimumNoticeMinutes).toBe(45);
  });

  it("Discard brings the saved values back into every card", async () => {
    await type("Buffer after each session", "99");
    segment("1 hour before").click();
    await flush();

    button("Discard changes").click();
    await flush();

    expect(input("Buffer after each session").value).toBe("15");
    expect(segment("2 hours before").getAttribute("aria-checked")).toBe("true");
    expect(badge()).toBe("All saved");
  });

  it("points off then Save keeps the numbers for later", async () => {
    q("[role=switch]")!.click(); // the first switch on the page: points
    await flush();
    button("Save settings").click();
    await flush();

    expect(db.settings.pointsEnabled).toBe(false);
    expect(db.settings.pointsEarnAmount).toBe(10);
    expect(db.settings.pointsDiscountLimitValue).toBe(50);
  });

  describe("Terms & privacy tab", () => {
    const editors = () => fixture.debugElement.queryAll(By.directive(RichTextEditorComponent));
    const quillOf = (i: number) =>
      (editors()[i].componentInstance as unknown as { quill: Quill }).quill;

    const openPolicies = async () => {
      Array.from(el().querySelectorAll<HTMLButtonElement>("[role=tab]"))
        .find((t) => t.textContent?.trim().startsWith("Terms & privacy"))!
        .click();
      await vi.waitFor(
        async () => {
          await flush();
          expect(editors()).toHaveLength(4);
          expect(
            editors().every((e) => (e.componentInstance as { ready(): boolean }).ready()),
          ).toBe(true);
        },
        // Quill is dynamically `import()`-ed on first use — see the same
        // note in policies-tab.spec.ts.
        { timeout: 20000 },
      );
    };

    it("shows what the server holds, the privacy policy in Arabic not written yet", async () => {
      await openPolicies();

      expect(quillOf(0).getText()).toContain("Full payment is required up front.");
      expect(quillOf(1).getText()).toContain("الدفع الكامل");
      expect(quillOf(3).getText()).toBe("\n");
      expect(q(".save-state")?.textContent?.trim()).toBe("All saved");
    }, 25000); // the one-time Quill import inside openPolicies() can be slow under heavy parallel test load

    it("writes a document in each language, saves, and the server then holds it as written", async () => {
      await openPolicies();
      quillOf(3).insertText(0, "نحن لا نشارك رقم هاتفك", "user");
      quillOf(0).insertText(0, "Updated: ", "user");
      await flush();
      expect(q(".save-state")?.textContent?.trim()).toBe("Unsaved changes");
      expect(db.policies.privacyPolicyAr).toBeNull(); // nothing sent yet

      button("Save settings").click();
      await flush();

      expect(db.policies.privacyPolicyAr).toBe('<p dir="rtl">نحن لا نشارك رقم هاتفك</p>');
      expect(db.policies.termsEn).toContain("Updated: ");
      // typed at the start of the heading: the heading and its "&amp;" survive the round trip
      expect(db.policies.termsEn).toContain("<h2>Updated: Terms &amp; Conditions</h2>");
      expect(notify.success).toHaveBeenCalledWith("SETTINGS.SAVED");
      expect(q(".save-state")?.textContent?.trim()).toBe("All saved");
      expect(button("Save settings").disabled).toBe(true);
    });

    it("an editor emptied on purpose is saved as nothing (null)", async () => {
      await openPolicies();

      quillOf(2).deleteText(0, quillOf(2).getLength(), "user");
      await flush();
      button("Save settings").click();
      await flush();

      expect(db.policies.privacyPolicyEn).toBeNull();
      expect(db.policies.termsEn).not.toBeNull();
    });

    it("saving the policies leaves the settings alone, and each tab keeps its own unsaved edits", async () => {
      await type("Buffer after each session", "40");
      await openPolicies();
      quillOf(0).insertText(0, "A ", "user");
      await flush();

      button("Save settings").click();
      await flush();

      expect(db.settings.bufferMinutes).toBe(15); // still unsaved on the other tab
      expect(db.policies.termsEn).toContain("A ");
      Array.from(el().querySelectorAll<HTMLButtonElement>("[role=tab]"))
        .find((t) => t.textContent?.trim().startsWith("Settings"))!
        .click();
      await flush();
      expect(input("Buffer after each session").value).toBe("40");
      expect(q(".save-state")?.textContent?.trim()).toBe("Unsaved changes");
    });
  });
});
