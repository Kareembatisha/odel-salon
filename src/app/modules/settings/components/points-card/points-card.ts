import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import {
  SegmentOption,
  SegmentedComponent,
} from "@shared/components/segmented/segmented.component";
import { PointsDiscountLimit, PointsExpiry, SettingsDraft } from "../../model/settings.model";
import { SettingsService } from "../../service/settings.service";
import {
  EXAMPLE_BOOKING_TOTAL,
  maxPointsDiscountExample,
} from "../../utils/settings-examples.util";
import { SettingsToggleComponent } from "../settings-toggle/settings-toggle";
import { SettingsNumberFieldComponent } from "../settings-number-field/settings-number-field";

/** What "Max discount" starts at when a limit is first chosen. */
const DEFAULT_PERCENT = 50;
const DEFAULT_FIXED = 50;

/**
 * Settings → Points: whether points are used at booking, how they are earned and redeemed, the
 * discount limit per booking, when they expire — and the sentence customers will read.
 *
 * Stored only for now (no effect until points are connected). While points are off the fields stay
 * visible but locked, so the numbers are still there when the owner switches them back on.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-points-card",
  standalone: true,
  imports: [
    TranslateModule,
    DetailsSectionComponent,
    SegmentedComponent,
    SettingsToggleComponent,
    SettingsNumberFieldComponent,
  ],
  templateUrl: "./points-card.html",
  styleUrl: "./points-card.scss",
})
export class SettingsPointsCard {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly draft = this.service.draft;
  protected readonly errors = this.service.errors;
  protected readonly readOnly = computed(() => !this.service.canEdit());
  /** The numbers are locked while points are off (or the page is read-only). */
  protected readonly locked = computed(() => this.readOnly() || !this.draft()?.pointsEnabled);

  private t(key: string, params?: Record<string, unknown>): string {
    this.language.currentLang(); // re-translate when the language changes
    return this.translate.instant(key, params);
  }

  protected readonly limitOptions = computed<SegmentOption[]>(() => [
    { value: PointsDiscountLimit.None, label: this.t("SETTINGS.POINTS.LIMIT_NONE") },
    { value: PointsDiscountLimit.Percent, label: this.t("SETTINGS.POINTS.LIMIT_PERCENT") },
    { value: PointsDiscountLimit.Fixed, label: this.t("SETTINGS.POINTS.LIMIT_FIXED") },
  ]);

  protected readonly expiryOptions = computed<SegmentOption[]>(() => [
    { value: PointsExpiry.Never, label: this.t("SETTINGS.POINTS.EXPIRY_NEVER") },
    { value: PointsExpiry.After6Months, label: this.t("SETTINGS.POINTS.EXPIRY_6") },
    { value: PointsExpiry.After12Months, label: this.t("SETTINGS.POINTS.EXPIRY_12") },
  ]);

  protected readonly hasLimit = computed(
    () => this.draft()?.pointsDiscountLimit !== PointsDiscountLimit.None,
  );

  /** The unit at the end of "Max discount": "% of booking" or "EGP". */
  protected readonly maxUnit = computed(() =>
    this.t(
      this.draft()?.pointsDiscountLimit === PointsDiscountLimit.Fixed
        ? "SETTINGS.UNIT.EGP"
        : "SETTINGS.UNIT.PERCENT_OF_BOOKING",
    ),
  );

  /** "Example: EGP 340 booking → max EGP 170 off." */
  protected readonly maxExample = computed(() => {
    const d = this.draft();
    if (!d) return "";
    const max = maxPointsDiscountExample(d.pointsDiscountLimit, d.pointsDiscountLimitValue);
    return max === null
      ? ""
      : this.t("SETTINGS.POINTS.MAX_EXAMPLE", { total: EXAMPLE_BOOKING_TOTAL, max });
  });

  /** "Earn 1 point per EGP 10 · 10 points = EGP 1 · use up to 50% of a booking" — what the app will say. */
  protected readonly customerSentence = computed(() => {
    const d = this.draft();
    if (!d || !(d.pointsEarnAmount > 0) || !(d.pointsValuePerTen > 0)) return "";
    const base = {
      earn: d.pointsEarnAmount,
      value: d.pointsValuePerTen,
      limit: d.pointsDiscountLimitValue,
    };
    if (d.pointsDiscountLimit === PointsDiscountLimit.None)
      return this.t("SETTINGS.POINTS.SENTENCE_NONE", base);
    if (!(d.pointsDiscountLimitValue && d.pointsDiscountLimitValue > 0)) return "";
    return this.t(
      d.pointsDiscountLimit === PointsDiscountLimit.Percent
        ? "SETTINGS.POINTS.SENTENCE_PERCENT"
        : "SETTINGS.POINTS.SENTENCE_FIXED",
      base,
    );
  });

  protected readonly NaN = NaN;

  protected unit(key: string): string {
    return this.t(`SETTINGS.UNIT.${key}`);
  }

  protected set(patch: Partial<SettingsDraft>): void {
    this.service.update(patch);
  }

  /**
   * Picking a limit: "No limit" has no value; a limit starts at a sensible value (kept when it
   * already fits — a leftover 250 isn't a percentage).
   */
  protected setLimit(limit: PointsDiscountLimit): void {
    const current = this.draft()?.pointsDiscountLimitValue ?? null;
    let value: number | null;
    if (limit === PointsDiscountLimit.None) value = null;
    else if (limit === PointsDiscountLimit.Percent)
      value = current !== null && current >= 1 && current <= 100 ? current : DEFAULT_PERCENT;
    else value = current !== null && current > 0 ? current : DEFAULT_FIXED;
    this.service.update({ pointsDiscountLimit: limit, pointsDiscountLimitValue: value });
  }
}
