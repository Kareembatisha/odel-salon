import { describe, expect, it } from "vitest";

import { CouponStatus, DiscountType } from "../model/coupon.model";
import {
  canDeleteCoupon,
  canToggleCoupon,
  couponStatusKey,
  couponStatusVariant,
  couponUsagePercent,
  couponUsageText,
  discountCapText,
  discountText,
} from "./coupon-labels.util";

describe("coupon labels", () => {
  it("offers Stop / Resume only on Active, Scheduled and Stopped coupons", () => {
    expect(canToggleCoupon({ status: CouponStatus.Active })).toBe(true);
    expect(canToggleCoupon({ status: CouponStatus.Scheduled })).toBe(true);
    expect(canToggleCoupon({ status: CouponStatus.Stopped })).toBe(true);
    expect(canToggleCoupon({ status: CouponStatus.Ended })).toBe(false);
    expect(canToggleCoupon({ status: CouponStatus.LimitReached })).toBe(false);
  });

  it("lets a coupon be deleted only while no booking used it", () => {
    expect(canDeleteCoupon({ usedCount: 0 })).toBe(true);
    expect(canDeleteCoupon({ usedCount: 1 })).toBe(false);
  });

  it("has a label and a colour for every status", () => {
    for (const s of [0, 1, 2, 3, 4] as CouponStatus[]) {
      expect(couponStatusKey(s)).toMatch(/^COUPONS\.STATUS\./);
      expect(couponStatusVariant(s)).toBeTruthy();
    }
    expect(couponStatusKey(CouponStatus.LimitReached)).toBe("COUPONS.STATUS.LIMIT_REACHED");
  });

  it("writes a percent as '20%' and a fixed amount as money", () => {
    expect(
      discountText({ discountType: DiscountType.Percent, discountValue: 20 }, "en", "EGP"),
    ).toBe("20%");
    expect(
      discountText({ discountType: DiscountType.Percent, discountValue: 12.5 }, "en", "EGP"),
    ).toBe("12.5%");
    expect(
      discountText({ discountType: DiscountType.FixedAmount, discountValue: 30 }, "en", "EGP"),
    ).toContain("30");
  });

  it("shows the cap only for a capped percent coupon", () => {
    const t = (key: string, p?: object) => `${key}:${JSON.stringify(p)}`;
    expect(
      discountCapText(
        { discountType: DiscountType.Percent, maxDiscountAmount: 50 },
        "en",
        "EGP",
        t,
      ),
    ).toContain("COUPONS.UP_TO");
    expect(
      discountCapText(
        { discountType: DiscountType.Percent, maxDiscountAmount: null },
        "en",
        "EGP",
        t,
      ),
    ).toBeNull();
    expect(
      discountCapText(
        { discountType: DiscountType.FixedAmount, maxDiscountAmount: 50 },
        "en",
        "EGP",
        t,
      ),
    ).toBeNull();
  });

  it("writes the usage as '37 / 200' or '37 · No limit', and the bar as a capped percent", () => {
    expect(couponUsageText({ usedCount: 37, usageLimit: 200 }, "en", "No limit")).toBe("37 / 200");
    expect(couponUsageText({ usedCount: 37, usageLimit: null }, "en", "No limit")).toBe(
      "37 · No limit",
    );
    expect(couponUsagePercent({ usedCount: 50, usageLimit: 200 })).toBe(25);
    expect(couponUsagePercent({ usedCount: 300, usageLimit: 200 })).toBe(100);
    expect(couponUsagePercent({ usedCount: 5, usageLimit: null })).toBe(0);
  });
});
