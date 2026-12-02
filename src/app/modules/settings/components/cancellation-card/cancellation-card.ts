import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { SettingsService } from "../../service/settings.service";
import { noShowExample } from "../../utils/settings-examples.util";
import { SettingsNumberFieldComponent } from "../settings-number-field/settings-number-field";

/**
 * Settings → Cancellation & penalty: what happens to the money when a booking is cancelled before
 * or after its time, and the penalty percent the customer loses after it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-cancellation-card",
  standalone: true,
  imports: [TranslateModule, DetailsSectionComponent, SettingsNumberFieldComponent],
  templateUrl: "./cancellation-card.html",
  styleUrl: "./cancellation-card.scss",
})
export class SettingsCancellationCard {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly draft = this.service.draft;
  protected readonly errors = this.service.errors;
  protected readonly readOnly = computed(() => !this.service.canEdit());

  protected readonly percentUnit = computed(() => {
    this.language.currentLang();
    return this.translate.instant("SETTINGS.UNIT.PERCENT");
  });

  /** "Example: EGP 340 booking → EGP 68 fee, EGP 272 refunded." for the percent being typed. */
  protected readonly example = computed(() => {
    this.language.currentLang();
    const percent = this.draft()?.noShowFeePercent ?? NaN;
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) return "";
    return this.translate.instant("SETTINGS.CANCELLATION.PENALTY_EXAMPLE", noShowExample(percent));
  });

  protected setPenalty(value: number): void {
    this.service.update({ noShowFeePercent: value });
  }
}
