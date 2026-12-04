import { FormBuilder, FormGroup } from "@angular/forms";

import { maxTrimmedLength, notBlank } from "@shared/validators/text.validators";
import { BookingType } from "@modules/bookings/model/booking.model";
import { COUPON_NAME_MAX_LENGTH, DiscountType } from "../model/coupon.model";
import {
  amountValidator,
  bookingTypesValidator,
  branchesValidator,
  codeValidator,
  discountValueValidator,
  endDateValidator,
  limitValidator,
  minOrderValidator,
  startDateValidator,
} from "./coupon-form.validators";

/** The form's raw value. Numbers are strings because the text field is a string value accessor. */
export interface CouponFormValue {
  code: string;
  nameAr: string;
  nameEn: string;
  discountType: DiscountType;
  discountValue: string;
  maxDiscountAmount: string;
  minOrderAmount: string;
  startDate: string;
  endDate: string;
  usageLimit: string;
  perCustomerLimit: string;
  firstBookingOnly: boolean;
  allBranches: boolean;
  branchIds: number[];
  bookingTypes: BookingType[];
}

/**
 * The create / edit coupon form. `options.allowPastStart` is edit mode (a running coupon started
 * in the past); `options.usedCount` is how many times it was used (the usage limit can't go
 * below it).
 */
export function createCouponForm(
  fb: FormBuilder,
  options: { allowPastStart: boolean; usedCount: number } = { allowPastStart: false, usedCount: 0 },
): FormGroup {
  return fb.group({
    code: ["", [codeValidator()]],
    nameAr: ["", [notBlank, maxTrimmedLength(COUPON_NAME_MAX_LENGTH)]],
    nameEn: ["", [notBlank, maxTrimmedLength(COUPON_NAME_MAX_LENGTH)]],
    discountType: [DiscountType.Percent as DiscountType],
    discountValue: ["", [discountValueValidator()]],
    maxDiscountAmount: ["", [amountValidator()]],
    minOrderAmount: ["", [minOrderValidator()]],
    startDate: ["", [startDateValidator(options.allowPastStart)]],
    endDate: ["", [endDateValidator()]],
    usageLimit: ["", [limitValidator(Math.max(1, options.usedCount))]],
    perCustomerLimit: ["1", [limitValidator()]],
    firstBookingOnly: [false],
    allBranches: [true],
    branchIds: [[] as number[], [branchesValidator()]],
    bookingTypes: [
      [BookingType.Regular, BookingType.Vip, BookingType.Home] as BookingType[],
      [bookingTypesValidator()],
    ],
  });
}
