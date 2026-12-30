import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  HostListener,
} from "@angular/core";
import { HasUnsavedChanges } from "@core/guards/unsaved-changes.guard";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule } from "@angular/forms";
import { ActivatedRoute, Router } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { FloatLabelInput } from "@shared/components/float-label-input/float-label-input";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import {
  SegmentOption,
  SegmentedComponent,
} from "@shared/components/segmented/segmented.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { SwitchComponent } from "@shared/components/switch/switch.component";
import { BookingType } from "@modules/bookings/model/booking.model";
import { BranchesService } from "@modules/branches/service/branches.service";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { cairoToday } from "@shared/utils/salon-date.util";
import { CouponDetails, DiscountType } from "../../model/coupon.model";
import { CouponsService } from "../../service/coupons.service";
import {
  COUPON_BOOKING_TYPES,
  couponBookingTypeKey,
  discountText,
} from "../../utils/coupon-labels.util";
import { createCouponForm } from "../../utils/coupon-form.factory";
import { applyCouponToForm, buildCouponPayload } from "../../utils/coupon-form.mapper";
import { limitValidator, parseNumber } from "../../utils/coupon-form.validators";
import { describeCouponRule } from "../../utils/coupon-summary.util";
import { BranchOption, CouponFormValue } from "../../model/coupon-view.model";

const LIST_ROUTE = "/main/coupons";

/** Field → validation error → translation key. */
const ERRORS: Record<string, Record<string, string>> = {
  code: { required: "COUPONS.VALIDATION.CODE_REQUIRED", code: "COUPONS.VALIDATION.CODE_FORMAT" },
  nameAr: {
    required: "COUPONS.VALIDATION.NAME_AR_REQUIRED",
    maxlength: "COUPONS.VALIDATION.NAME_MAX",
  },
  nameEn: {
    required: "COUPONS.VALIDATION.NAME_EN_REQUIRED",
    maxlength: "COUPONS.VALIDATION.NAME_MAX",
  },
  discountValue: {
    required: "COUPONS.VALIDATION.VALUE_REQUIRED",
    percent: "COUPONS.VALIDATION.PERCENT_RANGE",
    amount: "COUPONS.VALIDATION.AMOUNT_RANGE",
  },
  maxDiscountAmount: { amount: "COUPONS.VALIDATION.AMOUNT_RANGE" },
  minOrderAmount: {
    amount: "COUPONS.VALIDATION.AMOUNT_RANGE",
    minOrderFixed: "COUPONS.VALIDATION.MIN_ORDER_FIXED",
  },
  startDate: {
    required: "COUPONS.VALIDATION.START_REQUIRED",
    date: "COUPONS.VALIDATION.DATE_INVALID",
    past: "COUPONS.VALIDATION.START_PAST",
  },
  endDate: {
    date: "COUPONS.VALIDATION.DATE_INVALID",
    beforeStart: "COUPONS.VALIDATION.END_BEFORE_START",
  },
  usageLimit: {
    limit: "COUPONS.VALIDATION.LIMIT_RANGE",
    belowUsed: "COUPONS.VALIDATION.LIMIT_BELOW_USED",
  },
  perCustomerLimit: { limit: "COUPONS.VALIDATION.LIMIT_RANGE" },
};

/**
 * Create / edit coupon page (`/coupons/new`, `/coupons/:id/edit`).
 *
 * One form for both modes, in six sections — basics, discount, conditions, validity, limits and
 * branches — with a side card that reads the rule back as plain sentences while it is typed. The
 * Percent / Fixed switch decides which fields exist (the cap is Percent only). Validation mirrors
 * the contract inline; the backend's 400 / 409 messages (a taken code, a limit below the uses…)
 * arrive as interceptor toasts. A successful save is announced by CouponsService and returns to the
 * list.
 *
 * Edit mode: the code is locked once a booking used it, and the usage limit can't go below the
 * uses so far (the backend answers 409 otherwise); the start date may be in the past.
 */
@Component({
  selector: "app-coupon-form",
  standalone: true,
  imports: [
    ConfirmModalComponent,
    ReactiveFormsModule,
    TranslateModule,
    PageHeaderComponent,
    AppButtonComponent,
    FloatLabelInput,
    SegmentedComponent,
    SwitchComponent,
    SkeletonComponent,
    FailedStateComponent,
  ],
  templateUrl: "./coupon-form.html",
  styleUrl: "./coupon-form.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CouponForm implements HasUnsavedChanges {
  protected readonly leaveOpen = signal(false);
  private leaveResolve: ((leave: boolean) => void) | null = null;

  canLeave(): boolean | Promise<boolean> {
    if (!this.form.dirty) return true;
    this.leaveOpen.set(true);
    return new Promise<boolean>((resolve) => (this.leaveResolve = resolve));
  }

  protected settleLeave(leave: boolean): void {
    this.leaveOpen.set(false);
    this.leaveResolve?.(leave);
    this.leaveResolve = null;
  }

  @HostListener("window:beforeunload", ["$event"])
  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.form.dirty) event.preventDefault();
  }

  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly couponsService = inject(CouponsService);
  private readonly branchesService = inject(BranchesService);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private couponId: number | null = null;

  protected readonly isEditMode = signal(false);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = this.couponsService.saving;
  protected readonly branches = signal<BranchOption[]>([]);
  /** How many times the coupon was used (edit mode) — locks the code and floors the usage limit. */
  protected readonly usedCount = signal(0);
  protected readonly submitted = signal(false);

  protected readonly form = createCouponForm(this.fb, {
    allowPastStart: this.route.snapshot.paramMap.has("id"),
    usedCount: 0,
  });
  /** The form's current value as a signal (drives the preview and the conditional fields). */
  private readonly value = signal<CouponFormValue>(this.form.getRawValue());

  protected readonly today = cairoToday();
  protected get bookingTypes(): readonly BookingType[] {
    return COUPON_BOOKING_TYPES;
  }

  protected readonly titleKey = computed(() =>
    this.isEditMode() ? "COUPONS.FORM.EDIT_TITLE" : "COUPONS.FORM.CREATE_TITLE",
  );
  protected readonly subtitleKey = computed(() =>
    this.isEditMode() ? "COUPONS.FORM.EDIT_SUBTITLE" : "COUPONS.FORM.CREATE_SUBTITLE",
  );

  protected readonly isPercent = computed(() => this.value().discountType === DiscountType.Percent);
  protected readonly codeLocked = computed(() => this.isEditMode() && this.usedCount() > 0);
  protected readonly allBranches = computed(() => this.value().allBranches);
  protected readonly discountType = computed(() => this.value().discountType);
  protected readonly firstBookingOnly = computed(() => this.value().firstBookingOnly);
  protected readonly startDate = computed(() => this.value().startDate);

  protected readonly typeOptions = computed<SegmentOption[]>(() => {
    this.language.currentLang();
    return [
      { value: DiscountType.Percent, label: this.translate.instant("COUPONS.FORM.TYPE_PERCENT") },
      { value: DiscountType.FixedAmount, label: this.translate.instant("COUPONS.FORM.TYPE_FIXED") },
    ];
  });

  /** The rule read back as sentences, while it is typed. */
  protected readonly preview = computed(() => {
    const lang = this.language.currentLang();
    const v = this.value();
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const currency = t("SERVICES.CURRENCY");
    const discount = parseNumber(v.discountValue);
    const valid = discount !== null && Number.isFinite(discount) && discount > 0;

    return {
      code: v.code.trim().toUpperCase() || t("COUPONS.FORM.PREVIEW_CODE_EMPTY"),
      discount: valid
        ? discountText({ discountType: v.discountType, discountValue: discount }, lang, currency)
        : "—",
      lines: describeCouponRule(
        {
          discountType: v.discountType,
          discountValue: valid ? discount : null,
          maxDiscountAmount:
            v.discountType === DiscountType.Percent ? this.amountOrNull(v.maxDiscountAmount) : null,
          minOrderAmount: this.amountOrNull(v.minOrderAmount),
          startDate: v.startDate,
          endDate: v.endDate.trim() || null,
          usageLimit: this.countOrNull(v.usageLimit),
          perCustomerLimit: this.countOrNull(v.perCustomerLimit),
          firstBookingOnly: v.firstBookingOnly,
          allBranches: v.allBranches,
          branchCount: v.branchIds.length,
          bookingTypes: v.bookingTypes,
        },
        lang,
        currency,
        t,
      ),
    };
  });

  constructor() {
    this.watchForm();
    this.initializePage();
  }

  // ── Page lifecycle ───────────────────────────────────
  private initializePage(): void {
    const id = this.route.snapshot.paramMap.get("id");

    if (id === null) {
      this.load();
      return;
    }

    const couponId = Number(id);
    if (!Number.isInteger(couponId) || couponId <= 0) {
      void this.router.navigate([LIST_ROUTE]);
      return;
    }

    this.couponId = couponId;
    this.isEditMode.set(true);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);

    this.branchesService.loadOptions().subscribe((options) => {
      // oldest first, like the other screens' branch lists
      this.branches.set([...options].sort((a, b) => a.id - b.id));

      if (this.couponId === null) {
        this.form.patchValue({ startDate: this.today });
        this.loading.set(false);
        return;
      }

      this.couponsService.getCoupon(this.couponId).subscribe((coupon) => {
        this.loading.set(false);
        if (!coupon) {
          this.failed.set(true);
          return;
        }
        this.applyCoupon(coupon);
      });
    });
  }

  private applyCoupon(coupon: CouponDetails): void {
    this.usedCount.set(coupon.usedCount);
    applyCouponToForm(this.form, coupon);

    // the limit can't go below the uses so far; a used coupon keeps its code
    this.form.get("usageLimit")?.setValidators(limitValidator(Math.max(1, coupon.usedCount)));
    if (coupon.usedCount > 0) this.form.get("code")?.disable({ emitEvent: false });
    this.form.updateValueAndValidity();
    this.value.set(this.form.getRawValue());

    this.breadcrumbs.setBreadcrumbs([
      { label: "LAYOUT.NAV.COUPONS", route: LIST_ROUTE },
      { label: coupon.code },
    ]);
  }

  /** Keep the preview in step, and re-check the fields whose rule depends on another one. */
  private watchForm(): void {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.value.set(this.form.getRawValue());
    });

    const recheck = (source: string, targets: string[]): void => {
      this.form
        .get(source)
        ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          for (const name of targets)
            this.form.get(name)?.updateValueAndValidity({ emitEvent: false });
        });
    };
    recheck("discountType", ["discountValue", "minOrderAmount", "maxDiscountAmount"]);
    recheck("discountValue", ["minOrderAmount"]);
    recheck("startDate", ["endDate"]);
    recheck("allBranches", ["branchIds"]);
  }

  // ── Template helpers ─────────────────────────────────
  /** Translation key of the first error of a field once touched, else ''. */
  protected error(field: keyof typeof ERRORS): string {
    const control = this.form.get(field);
    if (!control?.touched || !control.errors) return "";
    const map = ERRORS[field];
    const key = Object.keys(control.errors).find((k) => map[k]);
    return key ? map[key] : "";
  }

  /** A checkbox group's own error ("pick at least one"), once the form was submitted or touched. */
  protected groupInvalid(field: "branchIds" | "bookingTypes"): boolean {
    const control = this.form.get(field);
    return !!control?.invalid && (this.submitted() || control.touched);
  }

  protected branchName(branch: BranchOption): string {
    return this.language.currentLang() === "ar" ? branch.nameAr : branch.nameEn;
  }

  protected typeKey(type: BookingType): string {
    return couponBookingTypeKey(type);
  }

  protected hasBranch(id: number): boolean {
    return this.value().branchIds.includes(id);
  }

  protected hasType(type: BookingType): boolean {
    return this.value().bookingTypes.includes(type);
  }

  // ── Field actions ────────────────────────────────────
  protected setType(type: string | number): void {
    this.form.patchValue({ discountType: type as DiscountType });
    this.form.markAsDirty();
  }

  protected setSwitch(field: "firstBookingOnly" | "allBranches", on: boolean): void {
    this.form.patchValue({ [field]: on });
    this.form.markAsDirty();
  }

  protected toggleBranch(id: number, checked: boolean): void {
    this.toggleIn("branchIds", id, checked);
  }

  protected toggleType(type: BookingType, checked: boolean): void {
    this.toggleIn("bookingTypes", type, checked);
  }

  private toggleIn(field: "branchIds" | "bookingTypes", item: number, checked: boolean): void {
    const control = this.form.get(field);
    if (!control) return;
    const current = (control.value as number[]).filter((x) => x !== item);
    control.setValue(checked ? [...current, item] : current);
    control.markAsTouched();
    control.markAsDirty();
  }

  // ── Actions ──────────────────────────────────────────
  protected submit(): void {
    this.submitted.set(true);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    if (this.saving()) return;

    const payload = buildCouponPayload(this.form.getRawValue() as CouponFormValue);

    if (this.couponId !== null) {
      this.couponsService.updateCoupon(this.couponId, payload).subscribe((ok) => {
        if (ok) this.leaveSaved();
      });
      return;
    }

    this.couponsService.createCoupon(payload).subscribe((id) => {
      if (id !== null) this.leaveSaved();
    });
  }

  /** After the errors render, move focus to the first invalid field so keyboard / screen-reader users land on it. */
  private leaveSaved(): void {
    this.form.markAsPristine();
    void this.router.navigate([LIST_ROUTE]);
  }

  private focusFirstError(): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLInputElement>(".fli--error input, .group--error input")
          ?.focus(),
      { injector: this.injector },
    );
  }

  protected cancel(): void {
    void this.router.navigate([LIST_ROUTE]);
  }

  // ── Parsing for the preview ──────────────────────────
  private amountOrNull(raw: string): number | null {
    const n = parseNumber(raw);
    return n !== null && Number.isFinite(n) && n > 0 ? n : null;
  }

  private countOrNull(raw: string): number | null {
    const n = parseNumber(raw);
    return n !== null && Number.isInteger(n) && n > 0 ? n : null;
  }
}
