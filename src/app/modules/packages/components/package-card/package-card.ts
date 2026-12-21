import { ChangeDetectionStrategy, Component, computed, inject, input, output } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { SwitchComponent } from "@shared/components/switch/switch.component";
import { activeBadgeVariant } from "@shared/utils/status-badge.util";
import { savingsAmount } from "../../../services/utils/service-option.util";

import { PackageListItem } from "../../model/package.model";
import { pickName } from "@shared/utils/localized-name.util";
import { PriceLine } from "../../model/package-view.model";
import { formatDuration, formatPrice } from "@shared/utils/price.util";

/**
 * PackageCard — one package in the list grid (same anatomy as ChairCard / BranchCard).
 *
 * Presentational: it shows only the controls it is allowed to and emits events; it never
 * checks permissions or calls the API. The status switch is controlled — the card never flips
 * `isActive` itself, so a refused re-activation (a service is no longer active…) simply leaves
 * the switch where it was.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-package-card",
  standalone: true,
  imports: [TranslateModule, AppButtonComponent, StatusBadgeComponent, SwitchComponent],
  templateUrl: "./package-card.html",
  styleUrl: "./package-card.scss",
})
export class PackageCard {
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);

  readonly pkg = input.required<PackageListItem>();

  /** Which controls this user may see — decided by the page from permissions. Edit also gates the status switch. */
  readonly canEdit = input<boolean>(false);
  readonly canDelete = input<boolean>(false);
  /** A mutation is running — the switch is disabled so a second click can't race the first. */
  readonly busy = input<boolean>(false);

  readonly edit = output<PackageListItem>();
  readonly delete = output<PackageListItem>();
  /** Asks the parent to flip `isActive`. */
  readonly toggleStatus = output<PackageListItem>();

  protected readonly name = computed(() => {
    const p = this.pkg();
    return pickName(p.nameAr, p.nameEn, this.language.currentLang());
  });

  /** The name in the other language, shown muted under the main one. */
  protected readonly otherName = computed(() => {
    const p = this.pkg();
    return pickName(p.nameEn, p.nameAr, this.language.currentLang());
  });
  protected readonly otherLang = computed(() =>
    this.language.currentLang() === "ar" ? "en" : "ar",
  );

  protected readonly serviceNames = computed(() => {
    const lang = this.language.currentLang();
    return this.pkg().services.map((s) => ({
      id: s.serviceId,
      name: pickName(s.nameAr, s.nameEn, lang),
    }));
  });

  protected readonly statusVariant = computed(() => activeBadgeVariant(this.pkg().isActive));

  protected readonly duration = computed(() => {
    const lang = this.language.currentLang();
    const units = {
      h: this.translate.instant("SERVICES.UNITS.H"),
      min: this.translate.instant("SERVICES.UNITS.MIN"),
    };
    return formatDuration(this.pkg().durationMinutes, units, lang);
  });

  /** Regular and VIP always have a price; home is "In branch only" when `homePrice` is null. */
  protected readonly lines = computed<PriceLine[]>(() => {
    const p = this.pkg();
    const lang = this.language.currentLang();
    const currency = this.translate.instant("SERVICES.CURRENCY");
    const fmt = (value: number | null) => formatPrice(value, lang, currency);

    const line = (
      key: PriceLine["key"],
      price: number | null,
      original: number | null,
    ): PriceLine => {
      const saving = savingsAmount(original, price);
      return {
        key,
        price: price === null ? null : fmt(price),
        original: saving > 0 ? fmt(original) : null,
        saving: saving > 0 ? fmt(saving) : null,
      };
    };

    return [
      line("REGULAR", p.regularPrice, p.originalRegularPrice),
      line("VIP", p.vipPrice, p.originalVipPrice),
      line("HOME", p.homePrice, p.originalHomePrice),
    ];
  });

  protected readonly hasFooter = computed(() => this.canEdit() || this.canDelete());
}
