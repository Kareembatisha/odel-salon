import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { SettingsService } from "../../service/settings.service";
import { SettingsNumberFieldComponent } from "../settings-number-field/settings-number-field";
import { SettingsToggleComponent } from "../settings-toggle/settings-toggle";

/**
 * Settings → Payment: which ways customers can pay up front (InstaPay, mobile wallets) and how long
 * the branch has to review a transfer before it shows as "late". At least one way must stay on:
 * the warning shows the moment both are off, not only after Save.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-payment-card",
  standalone: true,
  imports: [
    TranslateModule,
    DetailsSectionComponent,
    SettingsToggleComponent,
    SettingsNumberFieldComponent,
  ],
  templateUrl: "./payment-card.html",
  styleUrl: "./payment-card.scss",
})
export class SettingsPaymentCard {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly draft = this.service.draft;
  protected readonly errors = this.service.errors;
  protected readonly readOnly = computed(() => !this.service.canEdit());
  protected readonly cardGatewayConfigured = this.service.cardGatewayConfigured;

  /** Every way off — shown at once; a server error on `walletsEnabled` says the same after Save. */
  protected readonly noMethod = computed(() => {
    const d = this.draft();
    return !!d && !d.instaPayEnabled && !d.walletsEnabled && !d.cardEnabled;
  });

  /** The text of the payment problem, or "" when there is none (ours, or the server's). */
  protected readonly problem = computed(() => {
    this.language.currentLang();
    const e = this.errors()["walletsEnabled"];
    if (e)
      return "text" in e ? e.text : this.translate.instant(`SETTINGS.ERRORS.${e.key}`, e.params);
    return this.noMethod() ? this.translate.instant("SETTINGS.ERRORS.PAYMENT_REQUIRED") : "";
  });

  protected readonly minUnit = computed(() => {
    this.language.currentLang();
    return this.translate.instant("SETTINGS.UNIT.MIN");
  });

  protected setInstaPay(on: boolean): void {
    this.service.update({ instaPayEnabled: on });
  }

  protected setWallets(on: boolean): void {
    this.service.update({ walletsEnabled: on });
  }

  protected setCard(on: boolean): void {
    this.service.update({ cardEnabled: on });
  }

  protected setReviewTime(minutes: number): void {
    this.service.update({ paymentReviewMinutes: minutes });
  }
}
