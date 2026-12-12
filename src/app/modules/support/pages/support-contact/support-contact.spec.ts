import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../../auth/service/auth.service";
import { SupportInfo } from "../../model/support.model";
import { SUPPORT_REPOSITORY } from "../../repository/support.repository";
import { SupportContact } from "./support-contact";

const INFO: SupportInfo = {
  phone: "19999",
  whatsapp: "+201001234567",
  email: "support@odelsalon.com",
  addressAr: "العنوان",
  addressEn: "12 90th Street, Cairo",
  mapUrl: "https://maps.google.com/?q=30.0,31.4",
  social: {
    facebook: "https://facebook.com/odelsalon",
    instagram: null,
    tiktok: null,
    x: null,
    youtube: null,
    snapchat: null,
  },
};

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

describe("SupportContact", () => {
  let fixture: ComponentFixture<SupportContact>;
  let granted: string[];
  let getInfo: ReturnType<typeof vi.fn>;
  let updateInfo: ReturnType<typeof vi.fn>;
  let notify: { success: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };

  const el = () => fixture.nativeElement as HTMLElement;
  const input = (label: string) =>
    Array.from(el().querySelectorAll<HTMLElement>("app-float-label-input"))
      .find((c) => (c.querySelector("label")?.textContent ?? "").includes(label))!
      .querySelector<HTMLInputElement>("input")!;
  const type = (label: string, value: string) => {
    const field = input(label);
    field.value = value;
    field.dispatchEvent(new Event("input"));
    fixture.detectChanges();
  };
  const save = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>(".savebar app-button button")).find((b) =>
      (b.textContent ?? "").includes("Save changes"),
    );
  const discard = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>(".savebar app-button button")).find((b) =>
      (b.textContent ?? "").includes("Discard"),
    );

  async function open() {
    fixture = TestBed.createComponent(SupportContact);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  // The language is kept in localStorage: never leave Arabic behind for the next test.
  afterEach(() => localStorage.clear());

  beforeEach(() => {
    granted = ["Setting.View", "Setting.Edit"];
    getInfo = vi.fn(() => of(ok(INFO)));
    updateInfo = vi.fn(() => of(ok(null)));
    notify = { success: vi.fn(), warning: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SupportContact, TranslateModule.forRoot()],
      providers: [
        { provide: SUPPORT_REPOSITORY, useValue: { getInfo, updateInfo } },
        { provide: NotificationService, useValue: notify },
        { provide: AuthService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
  });

  it("shows the saved details, with an empty box for what is not set", async () => {
    await open();

    expect(input("Phone").value).toBe("19999");
    expect(input("Address (Arabic)").value).toBe("العنوان");
    expect(input("Facebook").value).toBe("https://facebook.com/odelsalon");
    expect(input("Instagram").value).toBe("");
    expect(save()).toBeUndefined(); // nothing changed: no save bar yet
    expect(el().querySelector(".savebar")).toBeNull();
  });

  it("offers a retry when the details can't be read", async () => {
    getInfo.mockReturnValue(throwError(() => new Error("500")));
    await open();

    expect(el().querySelector("app-failed-state")).not.toBeNull();
    expect(el().querySelector("form")).toBeNull();
  });

  it("shows the save bar with Discard and Save once something changed", async () => {
    await open();
    type("Phone", "16000");

    expect(el().querySelector(".savebar")?.textContent).toContain("Unsaved changes");
    expect(save()!.disabled).toBe(false);
    expect(discard()).toBeDefined();
  });

  it("saves the whole form: trimmed, and an emptied box is sent as null", async () => {
    await open();
    type("Phone", "  16000 ");
    type("Email", "");
    type("Instagram", "https://instagram.com/odelsalon");
    save()!.click();
    await settle();

    expect(updateInfo).toHaveBeenCalledTimes(1);
    const sent = updateInfo.mock.calls[0][0] as SupportInfo;
    expect(sent.phone).toBe("16000");
    expect(sent.email).toBeNull();
    expect(sent.social.instagram).toBe("https://instagram.com/odelsalon");
    expect(sent.social.x).toBeNull();
    expect(notify.success).toHaveBeenCalledWith("SUPPORT.INFO_SAVED");
    expect(el().querySelector(".savebar")).toBeNull(); // what was sent is now what is saved
  });

  it("sends nothing and says what is wrong when a field breaks the contract's rules", async () => {
    await open();
    type("Email", "not-an-email");
    type("Facebook", "facebook.com/odelsalon");
    save()!.click();
    await settle();

    expect(updateInfo).not.toHaveBeenCalled();
    expect(notify.warning).toHaveBeenCalledWith("SUPPORT.FIX_ERRORS");
    const errors = Array.from(el().querySelectorAll(".fli--error")).map((e) => e.textContent ?? "");
    expect(errors.some((t) => t.includes("Enter a valid email address."))).toBe(true);
    expect(errors.some((t) => t.includes("Enter a full link starting with http"))).toBe(true);
  });

  it("puts the server's 400 on the field it names, and clears it when that field is edited", async () => {
    updateInfo.mockReturnValue(
      throwError(() => ({
        status: 400,
        error: { errors: { "Social.Instagram": "Must be a valid http(s) URL" } },
      })),
    );
    await open();
    type("Instagram", "https://instagram.com/x");
    save()!.click();
    await settle();

    const field = input("Instagram").closest("app-float-label-input")!;
    expect(field.textContent).toContain("Must be a valid http(s) URL");
    expect(save()).toBeDefined(); // still unsaved

    type("Instagram", "https://instagram.com/y");
    expect(field.textContent).not.toContain("Must be a valid http(s) URL");
  });

  it("discards the edits", async () => {
    await open();
    type("Phone", "16000");
    discard()!.click();
    fixture.detectChanges();

    expect(input("Phone").value).toBe("19999");
    expect(el().querySelector(".savebar")).toBeNull();
  });

  it("is read-only without Setting.Edit", async () => {
    granted = ["Setting.View"];
    await open();

    expect(input("Phone").disabled).toBe(true);
    expect(save()).toBeUndefined();
  });

  const preview = () => el().querySelector(".app")!;

  it("previews what the customer app shows: only the details that are set", async () => {
    await open();
    const text = preview().textContent ?? "";

    expect(text).toContain("Call us");
    expect(text).toContain("19999");
    expect(text).toContain("support@odelsalon.com");
    expect(text).toContain("12 90th Street, Cairo"); // the English address, in an English page
    expect(preview().querySelector('a[href="tel:19999"]')).not.toBeNull();
    expect(preview().querySelector('a[href="mailto:support@odelsalon.com"]')).not.toBeNull();
    expect(preview().querySelector('a[href^="https://wa.me/201001234567"]')).not.toBeNull();
    // Only Facebook is set: one social icon.
    expect(preview().querySelectorAll(".app__social a")).toHaveLength(1);
  });

  it("updates the preview as you type, and drops a detail when its box is emptied", async () => {
    await open();
    type("Phone", "16000");
    expect(preview().textContent).toContain("16000");

    type("Phone", "");
    expect(preview().textContent).not.toContain("Call us");
    type("Instagram", "https://instagram.com/odelsalon");
    expect(preview().querySelectorAll(".app__social a")).toHaveLength(2);
  });

  it("names what is hidden in the app because it is empty", async () => {
    await open();
    const hidden =
      el().querySelector(".preview__note:not(.preview__note--warn)")?.textContent ?? "";

    expect(hidden).toContain("Hidden in the app:");
    expect(hidden).toContain("Instagram");
    expect(hidden).toContain("TikTok");
    expect(hidden).not.toContain("Phone");
    expect(hidden).not.toContain("Facebook");
  });

  it("shows a link only once it is valid", async () => {
    await open();
    type("Facebook", "facebook.com/odelsalon");

    expect(preview().querySelector(".app__social a")).toBeNull();
    expect(preview().querySelector(".app__social .off")).not.toBeNull();

    type("Facebook", "https://facebook.com/odelsalon");
    expect(preview().querySelector(".app__social a")?.getAttribute("href")).toBe(
      "https://facebook.com/odelsalon",
    );
  });

  it("warns when only one language's address is filled in", async () => {
    await open();
    expect(el().querySelector(".preview__note--warn")).toBeNull(); // both are set

    type("Address (Arabic)", "");
    expect(el().querySelector(".preview__note--warn")?.textContent).toContain(
      "The Arabic address is empty",
    );
  });

  it("previews the Arabic address with Arabic labels when the page is Arabic", async () => {
    TestBed.inject(TranslateService).setTranslation("ar", ar);
    TestBed.inject(LanguageService).setLang("ar");
    await open();

    expect(preview().textContent).toContain("العنوان"); // the Arabic address of the fixture
    expect(preview().textContent).toContain("اتصل بنا");
    expect(preview().textContent).not.toContain("12 90th Street");
    expect(el().querySelector(".preview__note:not(.preview__note--warn)")?.textContent).toContain(
      "،",
    );
  });

  it("explains an empty form: customers see nothing", async () => {
    getInfo.mockReturnValue(
      of(
        ok({
          phone: null,
          whatsapp: null,
          email: null,
          addressAr: null,
          addressEn: null,
          mapUrl: null,
          social: {
            facebook: null,
            instagram: null,
            tiktok: null,
            x: null,
            youtube: null,
            snapchat: null,
          },
        } as SupportInfo),
      ),
    );
    await open();

    expect(preview().textContent).toContain("Nothing is set");
    expect(el().querySelector(".app__rows")).toBeNull();
  });

  it("lets the user leave at once when nothing is unsaved", async () => {
    await open();

    expect(fixture.componentInstance.canLeave()).toBe(true);
  });

  it("asks before leaving with unsaved edits: Keep editing stays, Leave goes", async () => {
    await open();
    type("Phone", "16000");

    const stay = fixture.componentInstance.canLeave() as Promise<boolean>;
    fixture.detectChanges();
    expect(el().querySelector("app-confirm-modal")?.textContent).toContain("Leave without saving?");
    el()
      .querySelector<HTMLButtonElement>(".dialog__actions app-button:first-child button")!
      .click();
    expect(await stay).toBe(false);

    const leave = fixture.componentInstance.canLeave() as Promise<boolean>;
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>(".dialog__actions app-button:last-child button")!.click();
    expect(await leave).toBe(true);
  });
});
