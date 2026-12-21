import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import {
  SegmentOption,
  SegmentedComponent,
} from "@shared/components/segmented/segmented.component";
import { BOOKING_WINDOW_OPTIONS, SettingsDraft } from "../../model/settings.model";
import { SettingsService } from "../../service/settings.service";
import { localDigits } from "@core/i18n/localized-digits.parser";
import { slotTimesExample } from "../../utils/settings-examples.util";
import { SettingsNumberFieldComponent } from "../settings-number-field/settings-number-field";

/**
 * Settings → Booking: how far ahead customers can book, the minimum notice, the slot length and the
 * cleaning buffer. These three numbers are live: they change what customers see right away.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-booking-card",
  standalone: true,
  imports: [
    TranslateModule,
    DetailsSectionComponent,
    SegmentedComponent,
    SettingsNumberFieldComponent,
  ],
  templateUrl: "./booking-card.html",
  styleUrl: "./booking-card.scss",
})
export class SettingsBookingCard {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly draft = this.service.draft;
  protected readonly errors = this.service.errors;
  protected readonly readOnly = computed(() => !this.service.canEdit());

  /** 1 day is the only window the server accepts for now; 7 / 14 / 30 are shown, disabled. */
  protected readonly windowOptions = computed<SegmentOption[]>(() => {
    this.language.currentLang();
    return BOOKING_WINDOW_OPTIONS.map((o) => ({
      value: o.days,
      label: this.translate.instant(
        o.days === 1 ? "SETTINGS.BOOKING.DAY_ONE" : "SETTINGS.BOOKING.DAYS",
        { count: o.days },
      ),
      disabled: !o.available,
      title: o.available ? undefined : this.translate.instant("SETTINGS.BOOKING.COMING_SOON"),
    }));
  });

  protected readonly noticeHint = computed(() => {
    this.language.currentLang();
    return this.translate.instant("SETTINGS.BOOKING.MIN_NOTICE_HINT", {
      min: this.service.cancellationCutoffMinutes(),
    });
  });

  protected readonly slotHint = computed(() => {
    const arabic = this.language.currentLang() === "ar";
    const times = slotTimesExample(this.draft()?.slotMinutes ?? NaN)
      .map((time) => time.replace(/\d/g, (digit) => localDigits(Number(digit))))
      .join(arabic ? "، " : ", ");
    return times ? this.translate.instant("SETTINGS.BOOKING.SLOT_HINT", { times }) : "";
  });

  protected readonly minUnit = computed(() => {
    this.language.currentLang();
    return this.translate.instant("SETTINGS.UNIT.MIN");
  });

  protected set(patch: Partial<SettingsDraft>): void {
    this.service.update(patch);
  }
}
