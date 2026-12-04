import { AbstractControl, ValidationErrors, ValidatorFn } from "@angular/forms";

import { cairoToday, isValidDate } from "../../offers/utils/offer-dates.util";
import {
  COUPON_AMOUNT_MAX,
  COUPON_CODE_MAX_LENGTH,
  COUPON_CODE_MIN_LENGTH,
  COUPON_LIMIT_MAX,
  COUPON_PERCENT_MAX,
  COUPON_PERCENT_MIN,
  DiscountType,
} from "../model/coupon.model";

/** The text of a control, trimmed. */
const textOf = (control: AbstractControl): string => String(control.value ?? "").trim();

/** `""` / spaces mean "not set"; anything else is parsed (a non-number → `NaN`). */
export function parseNumber(raw: unknown): number | null {
  const text = String(raw ?? "").trim();
  return text === "" ? null : Number(text);
}

/** The discount type picked in the form (the other controls' rules depend on it). */
const typeOf = (control: AbstractControl): DiscountType | null =>
  (control.parent?.get("discountType")?.value as DiscountType | undefined) ?? null;

/** A positive amount in EGP with at most 2 decimals, up to the contract's maximum. */
function isAmount(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value > 0 &&
    value <= COUPON_AMOUNT_MAX &&
    Math.abs(value * 100 - Math.round(value * 100)) < 1e-6
  );
}

/** 3 – 20 English letters or digits (the backend saves it in upper case). */
export function codeValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const code = textOf(control);
    if (!code) return { required: true };
    if (
      !/^[A-Za-z0-9]+$/.test(code) ||
      code.length < COUPON_CODE_MIN_LENGTH ||
      code.length > COUPON_CODE_MAX_LENGTH
    ) {
      return { code: true };
    }
    return null;
  };
}

/** Required; a percent of 1 – 99, or a fixed amount in EGP (> 0, max 100,000, 2 decimals). */
export function discountValueValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = parseNumber(control.value);
    if (value === null) return { required: true };
    if (typeOf(control) === DiscountType.Percent) {
      return Number.isFinite(value) && value >= COUPON_PERCENT_MIN && value <= COUPON_PERCENT_MAX
        ? null
        : { percent: true };
    }
    return isAmount(value) ? null : { amount: true };
  };
}

/** Optional; when set it is an amount. (A fixed-amount coupon ignores it and hides the field.) */
export function amountValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = parseNumber(control.value);
    return value === null || isAmount(value) ? null : { amount: true };
  };
}

/** Optional minimum order; for a fixed amount it must be higher than the discount itself. */
export function minOrderValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const min = parseNumber(control.value);
    if (min === null) return null;
    if (!isAmount(min)) return { amount: true };
    if (typeOf(control) === DiscountType.FixedAmount) {
      const discount = parseNumber(control.parent?.get("discountValue")?.value);
      if (discount !== null && Number.isFinite(discount) && min <= discount) {
        return { minOrderFixed: true };
      }
    }
    return null;
  };
}

/** Optional limit: a whole number from 1 to 100,000. `min` = the uses so far (edit mode). */
export function limitValidator(min = 1): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = parseNumber(control.value);
    if (value === null) return null;
    if (!Number.isInteger(value) || value < 1 || value > COUPON_LIMIT_MAX) return { limit: true };
    if (value < min) return { belowUsed: { used: min } };
    return null;
  };
}

/** Required real date; a new coupon can't start in the past (an edit can). */
export function startDateValidator(allowPast: boolean): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = textOf(control);
    if (!value) return { required: true };
    if (!isValidDate(value)) return { date: true };
    return !allowPast && value < cairoToday() ? { past: true } : null;
  };
}

/** Optional end date: a real date on or after the start date. */
export function endDateValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = textOf(control);
    if (!value) return null;
    if (!isValidDate(value)) return { date: true };
    const start = String(control.parent?.get("startDate")?.value ?? "").trim();
    return start && isValidDate(start) && value < start ? { beforeStart: true } : null;
  };
}

/** At least one branch — unless the coupon is for every branch. */
export function branchesValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const all = !!control.parent?.get("allBranches")?.value;
    const ids = (control.value as number[] | null) ?? [];
    return all || ids.length ? null : { required: true };
  };
}

/** At least one booking type. */
export function bookingTypesValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null =>
    ((control.value as number[] | null) ?? []).length ? null : { required: true };
}
