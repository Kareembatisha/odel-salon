import { Type } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { firstValueFrom, of } from "rxjs";
import { onTestFinished, vi } from "vitest";

import ar from "../../../../assets/i18n/ar.json";
import en from "../../../../assets/i18n/en.json";
import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { AuthService } from "../../auth/service/auth.service";
import { SettingsData } from "../model/settings.model";
import { SETTINGS_REPOSITORY } from "../repository/settings.repository";
import { SettingsService } from "../service/settings.service";
import { settingsFixture } from "../utils/settings.fixture";

const ok = <T>(data: T) => ({
  status: true,
  statusCode: 200,
  message: "",
  data,
  meta: null,
  errors: null,
});

/**
 * Mounts one Settings card against the real {@link SettingsService} (fake repository) with the
 * settings already read — the way the page shows it.
 */
export async function mountCard<T>(
  card: Type<T>,
  opts: { data?: SettingsData; granted?: string[]; lang?: "en" | "ar" } = {},
) {
  const granted = opts.granted ?? [PERMISSIONS.Setting.View, PERMISSIONS.Setting.Edit];
  const updateSettings = vi.fn(() => of(ok(null)));
  TestBed.configureTestingModule({
    imports: [card, TranslateModule.forRoot()],
    providers: [
      {
        provide: SETTINGS_REPOSITORY,
        useValue: { getSettings: () => of(ok(opts.data ?? settingsFixture())), updateSettings },
      },
      { provide: AuthService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
      { provide: NotificationService, useValue: { success: vi.fn(), warning: vi.fn() } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation("en", en);
  translate.setTranslation("ar", ar);
  // the way the app switches: the language service sets ngx-translate, the stored choice and <html dir>
  TestBed.inject(LanguageService).setLang(opts.lang ?? "en");
  // ...and put it all back, so the next spec (of any file) starts from the default
  onTestFinished(() => {
    localStorage.removeItem("odl_lang");
    document.documentElement.setAttribute("lang", "en");
    document.documentElement.setAttribute("dir", "ltr");
  });

  const service = TestBed.inject(SettingsService);
  await firstValueFrom(service.load());
  const fixture: ComponentFixture<T> = TestBed.createComponent(card);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();

  const el = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    service,
    settle,
    el,
    q: (s: string) => el.querySelector<HTMLElement>(s),
    all: (s: string) => Array.from(el.querySelectorAll<HTMLElement>(s)),
    /** The number box whose label reads `label`. */
    input: (label: string) =>
      Array.from(el.querySelectorAll<HTMLInputElement>("input.fli__input")).find(
        (i) => i.getAttribute("aria-label") === label,
      ),
    /** Types into a box the way a user does. */
    type: async (input: HTMLInputElement, text: string) => {
      input.value = text;
      input.dispatchEvent(new Event("input"));
      await settle();
    },
    /** The segment button reading `label`. */
    segment: (label: string) =>
      Array.from(el.querySelectorAll<HTMLButtonElement>("[role=radio]")).find(
        (b) => b.textContent?.trim() === label,
      ),
    /** The message under the box labelled `label` (error first, else hint). */
    messageOf: (label: string) =>
      Array.from(el.querySelectorAll<HTMLElement>("app-float-label-input"))
        .find((f) => f.querySelector("input")?.getAttribute("aria-label") === label)
        ?.querySelector(".fli__message")
        ?.textContent?.replace(/\s+/g, " ")
        .trim(),
  };
}
