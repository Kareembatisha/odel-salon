import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { TranslateModule } from "@ngx-translate/core";
import { LanguageService, AppLang } from "@core/services/language.service";

interface LangOption {
  code: AppLang;
  label: string;
  nativeLabel: string;
}

const OPTIONS: LangOption[] = [
  { code: "en", label: "English", nativeLabel: "EN" },
  { code: "ar", label: "العربية", nativeLabel: "AR" },
];

/**
 * LanguageSwitcher — a single button in the header that switches straight to the other
 * language on click (only two languages exist, so there is nothing to pick from a list).
 * The button shows the language it switches TO, not the current one. Delegates the actual
 * switch — <html dir>/[lang] updates and persistence — to LanguageService.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-language-switcher",
  standalone: true,
  imports: [TranslateModule],
  templateUrl: "./language-switcher.html",
  styleUrl: "./language-switcher.scss",
})
export class LanguageSwitcher {
  protected readonly languageService = inject(LanguageService);

  protected readonly otherOption = () =>
    OPTIONS.find((o) => o.code !== this.languageService.currentLang()) ?? OPTIONS[1];

  protected toggleLang(): void {
    this.languageService.setLang(this.otherOption().code);
  }
}
