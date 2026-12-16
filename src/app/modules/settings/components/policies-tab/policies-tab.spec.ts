import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import type Quill from "quill";
import { Subject, firstValueFrom, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { RichTextEditorComponent } from "@shared/components/rich-text-editor/rich-text-editor.component";
import { AuthService } from "../../../auth/service/auth.service";
import { SettingsPolicies } from "../../model/settings.model";
import { SETTINGS_REPOSITORY } from "../../repository/settings.repository";
import { SettingsPoliciesService } from "../../service/settings-policies.service";
import { SettingsPoliciesTab } from "./policies-tab";

const ok = <T>(data: T) => ({
  status: true,
  statusCode: 200,
  message: "",
  data,
  meta: null,
  errors: null,
});
const seed = (): SettingsPolicies => ({
  termsAr: '<h2 dir="rtl">الشروط</h2><p dir="rtl">الدفع الكامل مطلوب.</p>',
  termsEn: "<h2>Terms &amp; Conditions</h2><p>Full payment is required up front.</p>",
  privacyPolicyAr: null,
  privacyPolicyEn: "<h2>Privacy Policy</h2><ul><li>We never share your phone number.</li></ul>",
  updatedAt: "2026-11-26T10:20:00Z",
});

describe("SettingsPoliciesTab", () => {
  let fixture: ComponentFixture<SettingsPoliciesTab>;
  let getPolicies: ReturnType<typeof vi.fn>;
  let updatePolicies: ReturnType<typeof vi.fn>;
  let granted: string[];

  const el = () => fixture.nativeElement as HTMLElement;
  const q = (s: string) => el().querySelector<HTMLElement>(s);
  const service = () => TestBed.inject(SettingsPoliciesService);
  const editors = () => fixture.debugElement.queryAll(By.directive(RichTextEditorComponent));
  const quillOf = (i: number) =>
    (editors()[i].componentInstance as unknown as { quill: Quill }).quill;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  /** Opens the tab and waits for the four editors (Quill loads on demand). */
  async function open() {
    fixture = TestBed.createComponent(SettingsPoliciesTab);
    fixture.detectChanges();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(editors()).toHaveLength(4);
        expect(editors().every((e) => (e.componentInstance as { ready(): boolean }).ready())).toBe(
          true,
        );
      },
      // Quill is dynamically `import()`-ed on first use (see
      // rich-text-editor.component.ts) and is ~200KB — the default 1000ms
      // waitFor timeout isn't enough for that one-time load under a loaded
      // test runner, which made this intermittently time out.
      { timeout: 20000 },
    );
  }

  beforeEach(() => {
    granted = [PERMISSIONS.Setting.View, PERMISSIONS.Setting.Edit];
    getPolicies = vi.fn(() => of(ok(seed())));
    updatePolicies = vi.fn(() => of(ok(null)));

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

    TestBed.configureTestingModule({
      imports: [SettingsPoliciesTab, TranslateModule.forRoot()],
      providers: [
        { provide: SETTINGS_REPOSITORY, useValue: { getPolicies, updatePolicies } },
        { provide: AuthService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
        { provide: NotificationService, useValue: { success: vi.fn(), warning: vi.fn() } },
      ],
    });
    const t = TestBed.inject(TranslateService);
    t.setTranslation("en", en);
    t.setTranslation("ar", ar);
    TestBed.inject(LanguageService).setLang("en");
  });

  afterEach(() => {
    localStorage.removeItem("odl_lang");
    document.documentElement.setAttribute("lang", "en");
    document.documentElement.setAttribute("dir", "ltr");
  });

  it("reads the policies on first open, showing skeletons until then", async () => {
    const pending = new Subject<ReturnType<typeof ok<SettingsPolicies>>>();
    getPolicies.mockReturnValueOnce(pending);
    fixture = TestBed.createComponent(SettingsPoliciesTab);
    fixture.detectChanges();

    expect(q(".docs")?.getAttribute("aria-busy")).toBe("true");
    expect(editors()).toHaveLength(0);

    pending.next(ok(seed()));
    pending.complete();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(editors()).toHaveLength(4);
    });
    expect(getPolicies).toHaveBeenCalledTimes(1);
  });

  it("shows Terms and Privacy policy, each in English and Arabic, with the saved text", async () => {
    await open();

    expect(
      Array.from(el().querySelectorAll("app-details-section .section__title")).map((h) =>
        h.textContent?.trim(),
      ),
    ).toEqual(["Terms & conditions", "Privacy policy"]);
    expect(
      Array.from(el().querySelectorAll(".pair__lang")).map((l) => l.textContent?.trim()),
    ).toEqual(["English", "Arabic", "English", "Arabic"]);
    expect(
      editors().map((e) => e.nativeElement.querySelector(".ql-editor").getAttribute("aria-label")),
    ).toEqual([
      "Terms & conditions — English",
      "Terms & conditions — Arabic",
      "Privacy policy — English",
      "Privacy policy — Arabic",
    ]);
    expect(quillOf(0).getText()).toContain("Full payment is required up front.");
    expect(quillOf(1).getText()).toContain("الدفع الكامل مطلوب.");
    expect(quillOf(2).getText()).toContain("We never share your phone number.");
    expect(quillOf(3).getText()).toBe("\n"); // "not written yet"
    expect(service().dirty()).toBe(false); // loading the documents is not an edit
  }, 25000); // the one-time Quill import inside open() can be slow under heavy parallel test load

  it("writes the Arabic documents right-to-left", async () => {
    await open();

    expect(
      editors().map((e) => e.nativeElement.querySelector(".ql-editor").getAttribute("dir")),
    ).toEqual(["ltr", "rtl", "ltr", "rtl"]);
  });

  it("explains that customers read them in their language, and that the text is cleaned on save", async () => {
    await open();

    expect(el().textContent).toContain("Customers read these in the app, in their language.");
    expect(el().textContent).toContain("scripts and unsafe links are removed");
  });

  it("an edit goes into the draft and makes it dirty", async () => {
    await open();

    quillOf(3).insertText(0, "سياسة الخصوصية", "user");
    await settle();

    expect(service().draft()!.privacyPolicyAr).toBe('<p dir="rtl">سياسة الخصوصية</p>');
    expect(service().dirty()).toBe(true);
  });

  it("keeps the edits when the tab is closed and opened again, without reading again", async () => {
    await open();
    quillOf(0).insertText(0, "NEW ", "user");
    await settle();
    fixture.destroy();

    await open();

    expect(getPolicies).toHaveBeenCalledTimes(1);
    expect(quillOf(0).getText()).toContain("NEW Terms");
    expect(service().dirty()).toBe(true);
  });

  it("shows what the server kept after a save (it cleans the HTML)", async () => {
    await open();
    quillOf(0).insertText(0, "Hello ", "user");
    await settle();
    // the server answers with the text cleaned and its own wording
    getPolicies.mockReturnValue(
      of(
        ok({
          ...seed(),
          termsEn: "<p>Cleaned by the server</p>",
          updatedAt: "2026-11-30T10:00:00Z",
        }),
      ),
    );

    await firstValueFrom(service().save());
    await settle();

    expect(quillOf(0).getText()).toBe("Cleaned by the server\n");
    expect(service().dirty()).toBe(false);
  });

  it("Discard puts the saved text back into the editors", async () => {
    await open();
    quillOf(0).insertText(0, "oops ", "user");
    await settle();

    service().discard();
    await settle();

    expect(quillOf(0).getText()).not.toContain("oops");
    expect(service().dirty()).toBe(false);
  });

  it("shows the server's complaint under the editor it names, and clears it when that editor is edited", async () => {
    await open();
    quillOf(0).insertText(0, "x", "user");
    await settle();
    updatePolicies.mockReturnValueOnce(
      throwError(() => ({
        status: 400,
        error: { errors: { termsEn: "Too long for this salon" } },
      })),
    );

    await firstValueFrom(service().save());
    await settle();
    expect(editors()[0].nativeElement.querySelector(".rte__error")?.textContent).toContain(
      "Too long for this salon",
    );
    expect(editors()[1].nativeElement.querySelector(".rte__error")).toBeNull();

    quillOf(0).insertText(0, "y", "user");
    await settle();
    expect(editors()[0].nativeElement.querySelector(".rte__error")).toBeNull();
  });

  it("is read-only without Setting.Edit", async () => {
    granted = [PERMISSIONS.Setting.View];
    await open();

    expect(quillOf(0).isEnabled()).toBe(false);
    expect(editors().every((e) => e.nativeElement.querySelector(".rte--disabled"))).toBe(true);
  });

  it("shows the failed state, and reads again on retry", async () => {
    getPolicies.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    fixture = TestBed.createComponent(SettingsPoliciesTab);
    fixture.detectChanges();
    await settle();
    expect(q("app-failed-state")).not.toBeNull();
    expect(editors()).toHaveLength(0);

    q("app-failed-state button")!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(editors()).toHaveLength(4);
    });
    expect(q("app-failed-state")).toBeNull();
  });

  it("speaks Arabic", async () => {
    TestBed.inject(LanguageService).setLang("ar");
    await open();

    expect(
      Array.from(el().querySelectorAll("app-details-section .section__title")).map((h) =>
        h.textContent?.trim(),
      ),
    ).toEqual(["الشروط والأحكام", "سياسة الخصوصية"]);
    expect(el().textContent).toContain("يقرأها العملاء في التطبيق بلغتهم.");
  });
});
