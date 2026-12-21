import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { formatBookingTime } from "@shared/utils/booking-dates.util";
import { asUtcIso } from "@shared/utils/utc-iso.util";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { activeBadgeVariant } from "@shared/utils/status-badge.util";
import { AuthService } from "../../../auth/service/auth.service";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { DetailsHeroComponent } from "@shared/components/details-hero/details-hero.component";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { InfoItem, InfoListComponent } from "@shared/components/info-list/info-list.component";
import { KeyFact, KeyFactsComponent } from "@shared/components/key-facts/key-facts.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import {
  StatusBadgeComponent,
  StatusBadgeVariant,
} from "@shared/components/status-badge/status-badge.component";
import { SwitchComponent } from "@shared/components/switch/switch.component";
import { BranchDetails as BranchDetailsModel } from "../../model/branch.model";
import { BranchesService } from "../../service/branches.service";
import {
  branchOpenState,
  cairoClock,
  closesNextDay,
  dayKey,
  shortTime,
  sortWorkingHours,
} from "../../utils/branch-hours.util";

const LIST_ROUTE = "/main/branches";

/**
 * Branch details (`/branches/:id`) — read-only view of everything the
 * `GET /branches/{id}` endpoint returns, plus the actions the user is allowed:
 * edit, show/hide in the app, delete (with confirmation).
 *
 * Layout: a hero (names, visible / open-now badges, address, the "shown in the app" switch, actions),
 * four key facts (today, open days, booking types, online payment), then the weekly schedule with
 * today highlighted and contact on the left; booking types, payment accounts and the record on the right.
 */
@Component({
  selector: "app-branch-details",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    DetailsHeroComponent,
    DetailsSectionComponent,
    KeyFactsComponent,
    InfoListComponent,
    AppButtonComponent,
    StatusBadgeComponent,
    SwitchComponent,
    SkeletonComponent,
    FailedStateComponent,
    ConfirmModalComponent,
  ],
  templateUrl: "./branch-details.html",
  styleUrl: "./branch-details.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BranchDetails implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly branches = inject(BranchesService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly translate = inject(TranslateService);

  protected readonly id = Number(this.route.snapshot.paramMap.get("id"));
  protected readonly dayKey = dayKey;

  protected readonly branch = signal<BranchDetailsModel | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = this.branches.saving;
  protected readonly confirmDeleteOpen = signal(false);

  protected readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.Branch.Edit));
  protected readonly canDelete = computed(() => this.auth.hasPermission(PERMISSIONS.Branch.Delete));

  protected readonly isArabic = computed(() => this.language.currentLang() === "ar");
  protected readonly primaryName = computed(() => {
    const b = this.branch();
    return b ? (this.isArabic() ? b.nameAr : b.nameEn) : "";
  });
  protected readonly secondaryName = computed(() => {
    const b = this.branch();
    return b ? (this.isArabic() ? b.nameEn : b.nameAr) : "";
  });
  protected readonly visibilityVariant = computed(() =>
    activeBadgeVariant(this.branch()?.isVisible ?? false),
  );
  protected readonly hours = computed(() => sortWorkingHours(this.branch()?.workingHours ?? []));

  // ── Open now (read when the branch loads — the page doesn't tick) ──
  private readonly clock = signal(new Date());
  protected readonly today = computed(() => cairoClock(this.clock()).day);
  private readonly openState = computed(() => branchOpenState(this.hours(), this.clock()));

  protected readonly openLabel = computed(() => {
    this.isArabic();
    const state = this.openState();
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    if (state.status === "open")
      return t("BRANCHES.DETAILS.OPEN_UNTIL", { time: this.time(state.time) });
    if (state.status === "dayOff") return t("BRANCHES.DETAILS.DAY_OFF_TODAY");
    return state.time
      ? t("BRANCHES.DETAILS.CLOSED_OPENS", { time: this.time(state.time) })
      : t("BRANCHES.DETAILS.CLOSED_NOW");
  });
  protected readonly openVariant = computed<StatusBadgeVariant>(() =>
    this.openState().status === "open" ? "success" : "neutral",
  );

  /** The three booking types and whether the branch takes them. */
  protected readonly bookingTypes = computed(() => {
    const b = this.branch();
    return [
      { key: "BRANCHES.TYPE.REGULAR", icon: "pi pi-user", on: !!b?.allowsRegular },
      { key: "BRANCHES.TYPE.VIP", icon: "pi pi-star", on: !!b?.allowsVip },
      { key: "BRANCHES.TYPE.HOME", icon: "pi pi-home", on: !!b?.allowsHome },
    ];
  });

  /** The two payment accounts customers pay to (`null` value = the method is off). */
  protected readonly payments = computed(() => {
    const b = this.branch();
    return [
      {
        key: "BRANCHES.FORM.INSTAPAY_ACCOUNT",
        short: "BRANCHES.DETAILS.INSTAPAY",
        icon: "pi pi-at",
        value: b?.instaPayAccount ?? null,
      },
      {
        key: "BRANCHES.FORM.WALLET_NUMBER",
        short: "BRANCHES.DETAILS.WALLET",
        icon: "pi pi-mobile",
        value: b?.walletNumber ?? null,
      },
    ];
  });

  /** The four figures under the hero. */
  protected readonly facts = computed<KeyFact[]>(() => {
    this.isArabic();
    const b = this.branch();
    if (!b) return [];
    const t = (key: string, params?: object): string => this.translate.instant(key, params);

    const todayHour = this.hours().find((h) => h.dayOfWeek === this.today());
    const todayValue = todayHour?.isOpen
      ? `${this.time(todayHour.openTime)} – ${this.time(todayHour.closeTime)}`
      : t("BRANCHES.FORM.DAY_OFF");

    const closedDays = this.hours().filter((h) => !h.isOpen);
    const openDays = this.hours().length - closedDays.length;

    const types = this.bookingTypes().filter((x) => x.on);
    const methods = this.payments().filter((x) => x.value);

    return [
      {
        label: t("BRANCHES.DETAILS.TODAY"),
        value: todayValue,
        hint: this.openLabel(),
        hintIcon: this.openState().status === "open" ? "pi pi-circle-fill" : "pi pi-clock",
        strong: true,
      },
      {
        label: t("BRANCHES.DETAILS.OPEN_DAYS"),
        value: t("BRANCHES.DETAILS.OPEN_DAYS_VALUE", { count: openDays, total: 7 }),
        hint: closedDays.length
          ? t("BRANCHES.DETAILS.DAYS_OFF", {
              days: closedDays
                .map((h) => t(dayKey(h.dayOfWeek)))
                .join(this.isArabic() ? "، " : ", "),
            })
          : t("BRANCHES.DETAILS.OPEN_EVERY_DAY"),
      },
      {
        label: t("BRANCHES.BOOKING_TYPES"),
        value: types.length
          ? types.map((x) => t(x.key)).join(" · ")
          : t("BRANCHES.DETAILS.NO_BOOKING_TYPES"),
        tone: types.length ? "default" : "danger",
      },
      {
        label: t("BRANCHES.DETAILS.ONLINE_PAYMENT"),
        value: methods.length
          ? methods.map((x) => t(x.short)).join(" · ")
          : t("BRANCHES.DETAILS.PAYMENT_OFF"),
      },
    ];
  });

  /** Address and phone for the contact card. */
  protected readonly contact = computed<InfoItem[]>(() => {
    this.isArabic();
    const b = this.branch();
    if (!b) return [];
    const t = (key: string): string => this.translate.instant(key);
    return [
      { label: t("BRANCHES.ADDRESS"), value: b.address, icon: "pi pi-map-marker" },
      {
        label: t("BRANCHES.PHONE"),
        value: b.phone,
        href: `tel:${b.phone}`,
        ltr: true,
        icon: "pi pi-phone",
      },
    ];
  });

  /** Created / last updated for the record card. */
  protected readonly record = computed<InfoItem[]>(() => {
    this.isArabic();
    const t = (key: string): string => this.translate.instant(key);
    return [
      { label: t("BRANCHES.DETAILS.CREATED_AT"), value: this.createdAt() },
      {
        label: t("BRANCHES.DETAILS.UPDATED_AT"),
        value: this.updatedAt() || t("BRANCHES.DETAILS.NOT_UPDATED"),
      },
    ];
  });

  protected readonly createdAt = computed(() => this.formatDate(this.branch()?.createdAt ?? null));
  protected readonly updatedAt = computed(() => this.formatDate(this.branch()?.updatedAt ?? null));

  ngOnInit(): void {
    if (!Number.isInteger(this.id) || this.id <= 0) {
      this.router.navigate([LIST_ROUTE]);
      return;
    }

    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);

    this.branches.getBranch(this.id).subscribe((branch) => {
      this.loading.set(false);

      if (!branch) {
        this.failed.set(true);
        return;
      }

      this.applyBranch(branch);
    });
  }

  private applyBranch(branch: BranchDetailsModel): void {
    this.branch.set(branch);
    this.clock.set(new Date());

    // The route's static breadcrumb says "Branch details"; swap in the real name.
    this.breadcrumbs.setBreadcrumbs([
      { label: "LAYOUT.NAV.BRANCHES", route: LIST_ROUTE },
      { label: this.isArabic() ? branch.nameAr : branch.nameEn },
    ]);
  }

  // ── Template helpers ───────────────────────────────────
  protected time(value: string | null): string {
    const lang = this.isArabic() ? "ar" : "en";
    return formatBookingTime(`2000-01-01T${shortTime(value)}`, lang);
  }

  protected overnight = closesNextDay;

  private formatDate(iso: string | null): string {
    if (!iso) return "";

    return new Intl.DateTimeFormat(this.isArabic() ? "ar-EG" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(asUtcIso(iso)));
  }

  // ── Actions ────────────────────────────────────────────
  protected edit(): void {
    this.router.navigate([LIST_ROUTE, this.id, "edit"]);
  }

  /** Flip visibility, then re-read the branch so the badge and `updatedAt` are the server's. */
  protected toggleStatus(): void {
    if (this.saving()) return;

    this.branches.toggleStatus(this.id).subscribe((ok) => {
      if (!ok) return;

      this.branches.getBranch(this.id).subscribe((branch) => {
        if (branch) this.applyBranch(branch);
      });
    });
  }

  protected confirmDelete(): void {
    this.branches.remove([this.id]).subscribe((ok) => {
      if (!ok) return;

      this.confirmDeleteOpen.set(false);
      this.router.navigate([LIST_ROUTE]);
    });
  }
}
