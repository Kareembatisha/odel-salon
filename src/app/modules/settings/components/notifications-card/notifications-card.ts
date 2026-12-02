import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import {
  SegmentOption,
  SegmentedComponent,
} from "@shared/components/segmented/segmented.component";
import { REMINDER_OPTIONS, ReminderMinutes } from "../../model/settings.model";
import { SettingsService } from "../../service/settings.service";
import { SettingsNumberFieldComponent } from "../settings-number-field/settings-number-field";

/**
 * Settings → Notifications: how long before the appointment the reminder goes out, and how long
 * after a session ends the customer is asked for a review. Stored only for now.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-notifications-card",
  standalone: true,
  imports: [
    TranslateModule,
    DetailsSectionComponent,
    SegmentedComponent,
    SettingsNumberFieldComponent,
  ],
  templateUrl: "./notifications-card.html",
  styleUrl: "./notifications-card.scss",
})
export class SettingsNotificationsCard {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly draft = this.service.draft;
  protected readonly errors = this.service.errors;
  protected readonly readOnly = computed(() => !this.service.canEdit());

  /** 1 hour / 2 hours / 1 day / 1 day and 2 hours before — the only four the server accepts. */
  protected readonly reminderOptions = computed<SegmentOption[]>(() => {
    this.language.currentLang();
    return REMINDER_OPTIONS.map((minutes) => ({
      value: minutes,
      label: this.translate.instant(`SETTINGS.NOTIFICATIONS.R${minutes}`),
    }));
  });

  protected readonly minUnit = computed(() => {
    this.language.currentLang();
    return this.translate.instant("SETTINGS.UNIT.MIN");
  });

  protected setReminder(minutes: string | number): void {
    this.service.update({ reminderMinutesBefore: +minutes as ReminderMinutes });
  }

  protected setReviewDelay(minutes: number): void {
    this.service.update({ reviewRequestDelayMinutes: minutes });
  }
}
