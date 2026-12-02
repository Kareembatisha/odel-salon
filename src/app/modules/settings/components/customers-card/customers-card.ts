import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { SettingsService } from "../../service/settings.service";
import { SettingsNumberFieldComponent } from "../settings-number-field/settings-number-field";
import { SettingsToggleComponent } from "../settings-toggle/settings-toggle";

/**
 * Settings → Customers: the "Repeated no-show" tag — on or off, and after how many missed bookings.
 * The tag only warns; blocking a customer stays manual. While it is off the number is locked.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-customers-card",
  standalone: true,
  imports: [
    TranslateModule,
    DetailsSectionComponent,
    SettingsToggleComponent,
    SettingsNumberFieldComponent,
  ],
  templateUrl: "./customers-card.html",
  styleUrl: "./customers-card.scss",
})
export class SettingsCustomersCard {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly draft = this.service.draft;
  protected readonly errors = this.service.errors;
  protected readonly readOnly = computed(() => !this.service.canEdit());
  protected readonly locked = computed(() => this.readOnly() || !this.draft()?.noShowAlertEnabled);

  protected readonly missedUnit = computed(() => {
    this.language.currentLang();
    return this.translate.instant("SETTINGS.UNIT.MISSED");
  });

  protected setEnabled(enabled: boolean): void {
    this.service.update({ noShowAlertEnabled: enabled });
  }

  protected setThreshold(count: number): void {
    this.service.update({ noShowAlertThreshold: count });
  }
}
