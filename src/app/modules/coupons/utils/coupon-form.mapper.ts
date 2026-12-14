import { FormGroup } from "@angular/forms";

import { CouponDetails, CouponPayload, DiscountType } from "../model/coupon.model";

import { parseNumber } from "./coupon-form.validators";
import { CouponFormValue } from "../model/coupon-view.model";

/** A saved coupon into the form (edit mode). */
export function applyCouponToForm(form: FormGroup, coupon: CouponDetails): void {
  const text = (value: number | null): string => (value === null ? "" : String(value));

  form.reset({
    code: coupon.code,
    nameAr: coupon.nameAr,
    nameEn: coupon.nameEn,
    discountType: coupon.discountType,
    discountValue: text(coupon.discountValue),
    maxDiscountAmount: text(coupon.maxDiscountAmount),
    minOrderAmount: text(coupon.minOrderAmount),
    startDate: coupon.startDate,
    endDate: coupon.endDate ?? "",
    usageLimit: text(coupon.usageLimit),
    perCustomerLimit: text(coupon.perCustomerLimit),
    firstBookingOnly: coupon.firstBookingOnly,
    allBranches: coupon.allBranches,
    branchIds: coupon.branches.map((b) => b.id),
    bookingTypes: [...coupon.bookingTypes],
  });
}

/**
 * The form into the request body. The server wants EVERY field on edit too. A fixed-amount coupon
 * sends no cap; "every branch" sends no branch ids; the code goes as typed (the backend saves it in
 * upper case).
 */
export function buildCouponPayload(value: CouponFormValue): CouponPayload {
  const isPercent = value.discountType === DiscountType.Percent;

  return {
    code: value.code.trim(),
    nameAr: value.nameAr.trim(),
    nameEn: value.nameEn.trim(),
    discountType: value.discountType,
    discountValue: Number(value.discountValue),
    maxDiscountAmount: isPercent ? parseNumber(value.maxDiscountAmount) : null,
    minOrderAmount: parseNumber(value.minOrderAmount),
    startDate: value.startDate.trim(),
    endDate: value.endDate.trim() || null,
    usageLimit: parseNumber(value.usageLimit),
    perCustomerLimit: parseNumber(value.perCustomerLimit),
    firstBookingOnly: value.firstBookingOnly,
    allBranches: value.allBranches,
    branchIds: value.allBranches ? [] : [...value.branchIds],
    bookingTypes: [...value.bookingTypes].sort((a, b) => a - b),
  };
}
