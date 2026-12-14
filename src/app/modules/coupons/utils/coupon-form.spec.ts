import { FormBuilder } from "@angular/forms";
import { describe, expect, it } from "vitest";

import { BookingType } from "@modules/bookings/model/booking.model";
import { cairoToday } from "@shared/utils/salon-date.util";
import { CouponDetails, CouponStatus, DiscountType } from "../model/coupon.model";
import { createCouponForm } from "./coupon-form.factory";
import { applyCouponToForm, buildCouponPayload } from "./coupon-form.mapper";
import { CouponFormValue } from "../model/coupon-view.model";

const fb = new FormBuilder();
const TODAY = cairoToday();

function filled(over: Partial<CouponFormValue> = {}) {
  const form = createCouponForm(fb);
  form.patchValue({
    code: "SUMMER20",
    nameAr: "خصم",
    nameEn: "Summer",
    discountValue: "20",
    startDate: TODAY,
    ...over,
  });
  // the page re-checks the rules that depend on another field; do the same for every control
  Object.values(form.controls).forEach((c) => c.updateValueAndValidity());
  return form;
}
const errorsOf = (form: ReturnType<typeof createCouponForm>, name: string) =>
  Object.keys(form.get(name)?.errors ?? {});

describe("coupon form", () => {
  it("is valid with the basics filled in", () => {
    const form = filled();
    const bad = Object.entries(form.controls)
      .filter(([, c]) => c.invalid)
      .map(([name, c]) => `${name}: ${Object.keys(c.errors ?? {})}`);
    expect(bad).toEqual([]);
  });

  describe("code", () => {
    it.each([
      ["", "required"],
      ["ab", "code"],
      ["has space", "code"],
      ["bad-char", "code"],
      ["A".repeat(21), "code"],
    ])("rejects %j", (code, error) => {
      expect(errorsOf(filled({ code }), "code")).toEqual([error]);
    });

    it.each(["abc", "SUMMER20", "a1B2c3", "A".repeat(20)])("accepts %j", (code) => {
      expect(filled({ code }).get("code")?.valid).toBe(true);
    });
  });

  describe("discount", () => {
    it("takes a percent of 1 – 99", () => {
      for (const bad of ["0", "100", "1.5x", ""]) {
        expect(filled({ discountValue: bad }).get("discountValue")?.valid, bad).toBe(false);
      }
      for (const ok of ["1", "20", "99", "12.5"]) {
        expect(filled({ discountValue: ok }).get("discountValue")?.valid, ok).toBe(true);
      }
    });

    it("takes a fixed amount above 0, up to 100,000, with 2 decimals", () => {
      const fixed = (v: string) =>
        filled({ discountType: DiscountType.FixedAmount, discountValue: v });

      expect(fixed("100").get("discountValue")?.valid).toBe(true);
      expect(fixed("100000").get("discountValue")?.valid).toBe(true);
      expect(fixed("12.34").get("discountValue")?.valid).toBe(true);
      expect(errorsOf(fixed("0"), "discountValue")).toEqual(["amount"]);
      expect(errorsOf(fixed("100001"), "discountValue")).toEqual(["amount"]);
      expect(errorsOf(fixed("1.234"), "discountValue")).toEqual(["amount"]);
    });

    it("re-checks the value when the type switches (a fixed amount may be 150, a percent may not)", () => {
      const form = filled({ discountValue: "150", discountType: DiscountType.FixedAmount });
      expect(form.get("discountValue")?.valid).toBe(true);

      form.get("discountType")?.setValue(DiscountType.Percent);
      form.get("discountValue")?.updateValueAndValidity();
      expect(errorsOf(form, "discountValue")).toEqual(["percent"]);
    });
  });

  describe("minimum order", () => {
    it("is optional, and an amount when set", () => {
      expect(filled({ minOrderAmount: "" }).get("minOrderAmount")?.valid).toBe(true);
      expect(filled({ minOrderAmount: "150" }).get("minOrderAmount")?.valid).toBe(true);
      expect(errorsOf(filled({ minOrderAmount: "-1" }), "minOrderAmount")).toEqual(["amount"]);
    });

    it("must be higher than a fixed discount", () => {
      const fixed = (min: string) =>
        filled({
          discountType: DiscountType.FixedAmount,
          discountValue: "50",
          minOrderAmount: min,
        });

      expect(errorsOf(fixed("50"), "minOrderAmount")).toEqual(["minOrderFixed"]);
      expect(errorsOf(fixed("40"), "minOrderAmount")).toEqual(["minOrderFixed"]);
      expect(fixed("51").get("minOrderAmount")?.valid).toBe(true);
    });
  });

  describe("dates", () => {
    it("needs a start date; a new coupon can't start in the past", () => {
      expect(errorsOf(filled({ startDate: "" }), "startDate")).toEqual(["required"]);
      expect(errorsOf(filled({ startDate: "2020-01-01" }), "startDate")).toEqual(["past"]);
      expect(errorsOf(filled({ startDate: "2026-02-31" }), "startDate")).toEqual(["date"]);
    });

    it("lets an edit start in the past", () => {
      const form = createCouponForm(fb, { allowPastStart: true, usedCount: 0 });
      form.patchValue({ startDate: "2020-01-01" });

      expect(form.get("startDate")?.valid).toBe(true);
    });

    it("keeps the end date optional and on or after the start", () => {
      expect(filled({ endDate: "" }).get("endDate")?.valid).toBe(true);
      expect(filled({ endDate: TODAY }).get("endDate")?.valid).toBe(true);
      expect(errorsOf(filled({ startDate: TODAY, endDate: "2020-01-01" }), "endDate")).toEqual([
        "beforeStart",
      ]);
    });
  });

  describe("limits", () => {
    it("are optional whole numbers from 1 to 100,000", () => {
      expect(filled({ usageLimit: "" }).get("usageLimit")?.valid).toBe(true);
      expect(filled({ usageLimit: "100000" }).get("usageLimit")?.valid).toBe(true);
      for (const bad of ["0", "100001", "1.5"]) {
        expect(errorsOf(filled({ usageLimit: bad }), "usageLimit"), bad).toEqual(["limit"]);
      }
    });

    it("can't go below the uses so far (edit)", () => {
      const form = createCouponForm(fb, { allowPastStart: true, usedCount: 37 });
      form.patchValue({ usageLimit: "36" });
      expect(errorsOf(form, "usageLimit")).toEqual(["belowUsed"]);

      form.patchValue({ usageLimit: "37" });
      expect(form.get("usageLimit")?.valid).toBe(true);
    });

    it("starts with one use per customer", () => {
      expect(createCouponForm(fb).get("perCustomerLimit")?.value).toBe("1");
    });
  });

  describe("branches and booking types", () => {
    it("needs a branch unless the coupon is for every branch", () => {
      const form = filled({ allBranches: true });
      expect(form.get("branchIds")?.valid).toBe(true);

      form.patchValue({ allBranches: false });
      form.get("branchIds")?.updateValueAndValidity();
      expect(errorsOf(form, "branchIds")).toEqual(["required"]);

      form.patchValue({ branchIds: [3] });
      expect(form.get("branchIds")?.valid).toBe(true);
    });

    it("needs at least one booking type, and starts with all three", () => {
      expect(createCouponForm(fb).get("bookingTypes")?.value).toEqual([0, 1, 2]);
      expect(errorsOf(filled({ bookingTypes: [] }), "bookingTypes")).toEqual(["required"]);
    });
  });
});

describe("buildCouponPayload", () => {
  const value = (over: Partial<CouponFormValue> = {}): CouponFormValue => ({
    ...(filled().getRawValue() as CouponFormValue),
    ...over,
  });

  it("sends every field, trimmed and typed", () => {
    expect(
      buildCouponPayload(
        value({
          code: " SUMMER20 ",
          maxDiscountAmount: "50",
          minOrderAmount: "150",
          endDate: "2026-12-31",
          usageLimit: "200",
          allBranches: false,
          branchIds: [3, 5],
          bookingTypes: [BookingType.Vip, BookingType.Regular],
        }),
      ),
    ).toEqual({
      code: "SUMMER20",
      nameAr: "خصم",
      nameEn: "Summer",
      discountType: DiscountType.Percent,
      discountValue: 20,
      maxDiscountAmount: 50,
      minOrderAmount: 150,
      startDate: TODAY,
      endDate: "2026-12-31",
      usageLimit: 200,
      perCustomerLimit: 1,
      firstBookingOnly: false,
      allBranches: false,
      branchIds: [3, 5],
      bookingTypes: [0, 1],
    });
  });

  it("sends null for what is left empty", () => {
    const p = buildCouponPayload(value());

    expect(p.maxDiscountAmount).toBeNull();
    expect(p.minOrderAmount).toBeNull();
    expect(p.endDate).toBeNull();
    expect(p.usageLimit).toBeNull();
  });

  it("drops the cap for a fixed amount, and the branch ids for every branch", () => {
    const p = buildCouponPayload(
      value({
        discountType: DiscountType.FixedAmount,
        maxDiscountAmount: "50",
        allBranches: true,
        branchIds: [3],
      }),
    );

    expect(p.maxDiscountAmount).toBeNull();
    expect(p.branchIds).toEqual([]);
  });
});

describe("applyCouponToForm", () => {
  it("fills the form from a saved coupon, with the branch ids and empty strings for null", () => {
    const form = createCouponForm(fb, { allowPastStart: true, usedCount: 0 });
    const coupon: CouponDetails = {
      id: 14,
      code: "SUMMER20",
      nameAr: "خصم",
      nameEn: "Summer",
      discountType: DiscountType.Percent,
      discountValue: 20,
      maxDiscountAmount: 50,
      minOrderAmount: null,
      startDate: "2026-12-01",
      endDate: null,
      usageLimit: 200,
      perCustomerLimit: null,
      firstBookingOnly: true,
      usedCount: 37,
      allBranches: false,
      bookingTypes: [0, 1],
      status: CouponStatus.Active,
      stoppedAt: null,
      branches: [
        { id: 3, nameAr: "ا", nameEn: "A" },
        { id: 5, nameAr: "ب", nameEn: "B" },
      ],
      remainingCount: 163,
      totalDiscount: 1620.5,
      createdAt: "2026-11-28T10:15:00",
      updatedAt: null,
    };

    applyCouponToForm(form, coupon);

    expect(form.getRawValue()).toMatchObject({
      code: "SUMMER20",
      discountValue: "20",
      maxDiscountAmount: "50",
      minOrderAmount: "",
      endDate: "",
      usageLimit: "200",
      perCustomerLimit: "",
      firstBookingOnly: true,
      allBranches: false,
      branchIds: [3, 5],
      bookingTypes: [0, 1],
    });
  });
});
