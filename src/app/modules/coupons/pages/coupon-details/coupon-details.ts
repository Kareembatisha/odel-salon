import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { asUtcIso } from "@shared/utils/utc-iso.util";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { DetailsHeroComponent } from "@shared/components/details-hero/details-hero.component";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { InfoItem, InfoListComponent } from "@shared/components/info-list/info-list.component";
import { KeyFactsComponent } from "@shared/components/key-facts/key-facts.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { AuthService } from "../../../auth/service/auth.service";
import { formatSalonDate } from "@shared/utils/salon-date.util";

import { CouponDetails } from "../../model/coupon.model";
import { CouponsService } from "../../service/coupons.service";
import {
  canDeleteCoupon,
  canToggleCoupon,
  couponBookingTypeKey,
  couponStatusKey,
  couponStatusVariant,
  couponUsageText,
  discountCapText,
  discountText,
  isCouponStopped,
  COUPON_BOOKING_TYPES,
} from "../../utils/coupon-labels.util";
import { describeCouponRule, ruleOf } from "../../utils/coupon-summary.util";
import { CouponView, ViewState } from "../../model/coupon-view.model";
import { formatPrice } from "@shared/utils/price.util";

const LIST_ROUTE = "/main/coupons";

/**
 * Coupon details (`/coupons/:id`): the code and its status, how much it was used and how much it
 * took off, the rule in plain sentences, and the details (names, dates, limits, types, branches).
 * "View bookings" opens the bookings made with it (`/bookings?couponId=`).
 *
 * Actions follow the list: edit (`Coupon.Edit`), stop / resume (only on Active, Scheduled and
 * Stopped), delete (`Coupon.Delete`, disabled once a booking used it — stop it instead).
 */
@Component({
  selector: "app-coupon-details",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    AppButtonComponent,
    ConfirmModalComponent,
    DetailsHeroComponent,
    DetailsSectionComponent,
    FailedStateComponent,
    InfoListComponent,
    KeyFactsComponent,
    SkeletonComponent,
    StatusBadgeComponent,
  ],
  templateUrl: "./coupon-details.html",
  styleUrl: "./coupon-details.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CouponDetailsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(CouponsService);
  private readonly auth = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly breadcrumbs = inject(BreadcrumbService);

  protected readonly id = Number(this.route.snapshot.paramMap.get("id"));
  protected readonly state = signal<ViewState>("loading");
  private readonly coupon = signal<CouponDetails | null>(null);
  protected readonly saving = this.service.saving;
  protected readonly confirmingDelete = signal(false);
  protected readonly confirmingStop = signal(false);

  protected readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.Coupon.Edit));
  protected readonly canDelete = computed(() => this.auth.hasPermission(PERMISSIONS.Coupon.Delete));
  protected readonly canViewBookings = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Booking.View),
  );

  protected readonly view = computed<CouponView | null>(() => {
    const c = this.coupon();
    return c ? this.toView(c, this.language.currentLang()) : null;
  });

  ngOnInit(): void {
    if (!Number.isInteger(this.id) || this.id <= 0) {
      void this.router.navigate([LIST_ROUTE]);
      return;
    }
    this.load();
  }

  protected load(): void {
    this.state.set("loading");
    this.service.getCoupon(this.id).subscribe((coupon) => {
      if (!coupon) {
        this.coupon.set(null);
        this.state.set("failed");
        return;
      }
      this.coupon.set(coupon);
      this.state.set("ready");
      // The route's static breadcrumb says "Coupon details"; swap in the code.
      this.breadcrumbs.setBreadcrumbs([
        { label: "LAYOUT.NAV.COUPONS", route: LIST_ROUTE },
        { label: coupon.code },
      ]);
    });
  }

  protected toggle(): void {
    if (!this.coupon() || !this.canEdit() || this.saving()) return;
    // Stopping takes the code away from customers at once, so it asks first; resuming doesn't.
    if (!this.view()?.stopped) {
      this.confirmingStop.set(true);
      return;
    }
    this.sendToggle();
  }

  protected confirmStop(): void {
    if (!this.canEdit() || this.saving()) return;
    this.confirmingStop.set(false);
    this.sendToggle();
  }

  private sendToggle(): void {
    const c = this.coupon();
    if (c) this.service.toggleStatus(c).subscribe((ok) => ok && this.load());
  }

  protected askDelete(): void {
    if (this.canDelete() && this.view()?.canDelete) this.confirmingDelete.set(true);
  }

  protected confirmDelete(): void {
    if (!this.canDelete() || this.saving()) return;
    this.service.remove([this.id]).subscribe((ok) => {
      if (ok) {
        this.confirmingDelete.set(false);
        void this.router.navigate([LIST_ROUTE]);
      }
    });
  }

  protected deleteMessage(): string {
    return this.translate.instant("COUPONS.DELETE.MESSAGE_ONE", {
      code: this.coupon()?.code ?? "",
    });
  }

  private toView(c: CouponDetails, lang: string): CouponView {
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const currency = t("SERVICES.CURRENCY");
    const number = (value: number): string =>
      new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US").format(value);
    const cap = discountCapText(c, lang, currency, t);
    const dateTime = (iso: string): string =>
      new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Cairo",
      }).format(new Date(asUtcIso(iso)));

    const types = COUPON_BOOKING_TYPES.filter((type) => c.bookingTypes.includes(type))
      .map((type) => t(couponBookingTypeKey(type)))
      .join(" · ");
    const branches = c.allBranches
      ? t("COUPONS.RULE.ALL_BRANCHES")
      : c.branches.map((b) => (lang === "ar" ? b.nameAr : b.nameEn)).join(" · ");

    const info: InfoItem[] = [
      { label: t("COUPONS.FORM.NAME_AR"), value: c.nameAr },
      { label: t("COUPONS.FORM.NAME_EN"), value: c.nameEn },
      { label: t("COUPONS.FORM.START_DATE"), value: formatSalonDate(c.startDate, lang) },
      {
        label: t("COUPONS.FORM.END_DATE"),
        value: c.endDate ? formatSalonDate(c.endDate, lang) : t("COUPONS.NO_END"),
      },
      {
        label: t("COUPONS.FORM.PER_CUSTOMER"),
        value: c.perCustomerLimit === null ? t("COUPONS.NO_LIMIT") : number(c.perCustomerLimit),
      },
      { label: t("COUPONS.DETAILS.BOOKING_TYPES"), value: types },
      { label: t("COUPONS.DETAILS.BRANCHES"), value: branches },
      { label: t("COUPONS.DETAILS.CREATED"), value: dateTime(c.createdAt) },
    ];
    if (c.updatedAt)
      info.push({ label: t("COUPONS.DETAILS.UPDATED"), value: dateTime(c.updatedAt) });
    if (c.stoppedAt)
      info.push({ label: t("COUPONS.DETAILS.STOPPED_AT"), value: dateTime(c.stoppedAt) });

    return {
      code: c.code,
      name: lang === "ar" ? c.nameAr : c.nameEn,
      discount: cap
        ? `${discountText(c, lang, currency)} · ${cap}`
        : discountText(c, lang, currency),
      statusLabel: t(couponStatusKey(c.status)),
      statusVariant: couponStatusVariant(c.status),
      facts: [
        {
          label: t("COUPONS.DETAILS.USED"),
          value: number(c.usedCount),
          hint: couponUsageText(c, lang, t("COUPONS.NO_LIMIT")),
          hintIcon: "pi pi-chart-bar",
        },
        {
          label: t("COUPONS.DETAILS.REMAINING"),
          value: c.remainingCount === null ? t("COUPONS.NO_LIMIT") : number(c.remainingCount),
        },
        {
          label: t("COUPONS.DETAILS.TOTAL_DISCOUNT"),
          value: formatPrice(c.totalDiscount, lang, currency),
        },
      ],
      rule: describeCouponRule(ruleOf(c), lang, currency, t),
      info,
      canToggle: canToggleCoupon(c),
      stopped: isCouponStopped(c),
      canDelete: canDeleteCoupon(c),
      usedCount: c.usedCount,
    };
  }
}
