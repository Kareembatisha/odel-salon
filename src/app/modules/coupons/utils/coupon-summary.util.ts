import { formatSalonDate } from "@shared/utils/salon-date.util";

import { COUPON_BOOKING_TYPES, couponBookingTypeKey, discountText } from "./coupon-labels.util";
import { CouponDetails, CouponListItem, DiscountType } from "../model/coupon.model";
import { CouponRuleInput, Translate } from "../model/coupon-view.model";
import { formatPrice } from "@shared/utils/price.util";

/**
 * The rule as short sentences, for the form's side preview and the details page: what it takes
 * off, from what order, when, who can use it, where and for which booking types. Each line is
 * already translated; a rule that isn't filled in yet is simply left out.
 */
export function describeCouponRule(
  rule: CouponRuleInput,
  lang: string,
  currency: string,
  t: Translate,
): string[] {
  const lines: string[] = [];
  const value = rule.discountValue;

  if (value !== null && value > 0) {
    const off = discountText(
      { discountType: rule.discountType, discountValue: value },
      lang,
      currency,
    );
    lines.push(
      rule.discountType === DiscountType.Percent && rule.maxDiscountAmount !== null
        ? t("COUPONS.RULE.PERCENT_CAPPED", {
            value: off,
            cap: formatPrice(rule.maxDiscountAmount, lang, currency),
          })
        : t("COUPONS.RULE.OFF", { value: off }),
    );
  }
  if (rule.minOrderAmount !== null) {
    lines.push(
      t("COUPONS.RULE.MIN_ORDER", { amount: formatPrice(rule.minOrderAmount, lang, currency) }),
    );
  }
  if (rule.startDate) {
    lines.push(
      rule.endDate
        ? t("COUPONS.RULE.BETWEEN", {
            from: formatSalonDate(rule.startDate, lang),
            to: formatSalonDate(rule.endDate, lang),
          })
        : t("COUPONS.RULE.FROM", { from: formatSalonDate(rule.startDate, lang) }),
    );
  }
  if (rule.firstBookingOnly) lines.push(t("COUPONS.RULE.FIRST_BOOKING"));
  if (rule.perCustomerLimit !== null) {
    lines.push(t("COUPONS.RULE.PER_CUSTOMER", { count: rule.perCustomerLimit }));
  }
  if (rule.usageLimit !== null)
    lines.push(t("COUPONS.RULE.USAGE_LIMIT", { count: rule.usageLimit }));

  lines.push(
    rule.allBranches
      ? t("COUPONS.RULE.ALL_BRANCHES")
      : t("COUPONS.RULE.BRANCHES", { count: rule.branchCount }),
  );

  const types = COUPON_BOOKING_TYPES.filter((type) => rule.bookingTypes.includes(type));
  if (types.length) {
    lines.push(
      t("COUPONS.RULE.TYPES", {
        types: types.map((type) => t(couponBookingTypeKey(type))).join(" · "),
      }),
    );
  }
  return lines;
}

/** A saved coupon as the preview's input (the details page uses the same sentences). */
export function ruleOf(coupon: CouponListItem | CouponDetails): CouponRuleInput {
  return {
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    maxDiscountAmount: coupon.maxDiscountAmount,
    minOrderAmount: coupon.minOrderAmount,
    startDate: coupon.startDate,
    endDate: coupon.endDate,
    usageLimit: coupon.usageLimit,
    perCustomerLimit: coupon.perCustomerLimit,
    firstBookingOnly: coupon.firstBookingOnly,
    allBranches: coupon.allBranches,
    branchCount: "branches" in coupon ? coupon.branches.length : 0,
    bookingTypes: coupon.bookingTypes,
  };
}
