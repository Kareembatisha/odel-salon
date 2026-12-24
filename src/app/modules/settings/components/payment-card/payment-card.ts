import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TranslateModule } from "@ngx-translate/core";

import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { SettingsService } from "../../service/settings.service";
import { SettingsToggleComponent } from "../settings-toggle/settings-toggle";

/**
 * Settings → Payment: which ways customers can pay online — card and mobile wallet, both through
 * Paymob (paying fully with points is always possible). Both off is allowed, but the page warns
 * that customers can then only use points: the dashboard can't tell whether Paymob itself is set
 * up on the server, so the note under the toggles says the server needs it too.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-payment-card",
  standalone: true,
  imports: [TranslateModule, DetailsSectionComponent, SettingsToggleComponent],
  templateUrl: "./payment-card.html",
  styleUrl: "./payment-card.scss",
})
export class SettingsPaymentCard {
  private readonly service = inject(SettingsService);

  protected readonly draft = this.service.draft;
  protected readonly readOnly = computed(() => !this.service.canEdit());

  /** Both online ways off: only points are left — a warning, never a blocked save. */
  protected readonly pointsOnly = computed(() => {
    const d = this.draft();
    return !!d && !d.cardEnabled && !d.walletEnabled;
  });

  protected setCard(on: boolean): void {
    this.service.update({ cardEnabled: on });
  }

  protected setWallet(on: boolean): void {
    this.service.update({ walletEnabled: on });
  }
}
