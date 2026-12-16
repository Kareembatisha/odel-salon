import { describe, expect, it } from "vitest";

import { PointsDiscountLimit } from "../model/settings.model";
import { toDraft } from "./settings-payload.util";
import { settingsFixture } from "./settings.fixture";
import { reasonNameError, validateSettings } from "./settings-validation.util";

const draftWith = (over: Parameters<typeof settingsFixture>[0] = {}) =>
  toDraft(settingsFixture(over));
const CUTOFF = 30;
const errorsOf = (over: Parameters<typeof settingsFixture>[0] = {}, cutoff = CUTOFF) =>
  validateSettings(draftWith(over), cutoff);

describe("validateSettings", () => {
  it("accepts the settings the server returned", () => {
    expect(errorsOf()).toEqual({});
  });

  describe("booking", () => {
    it("allows only the same day for now", () => {
      expect(errorsOf({ bookingWindowDays: 7 })["bookingWindowDays"]).toEqual({
        key: "WINDOW_ONLY_TODAY",
      });
    });

    it("keeps minimum notice within 0–1440 and never below the cancellation cutoff", () => {
      expect(errorsOf({ minimumNoticeMinutes: 1441 })["minimumNoticeMinutes"]?.key).toBe("RANGE");
      expect(errorsOf({ minimumNoticeMinutes: -1 }, 0)["minimumNoticeMinutes"]?.key).toBe("RANGE");
      expect(errorsOf({ minimumNoticeMinutes: 15 })["minimumNoticeMinutes"]).toEqual({
        key: "NOTICE_BELOW_CUTOFF",
        params: { min: 30 },
      });
      expect(errorsOf({ minimumNoticeMinutes: 30 })["minimumNoticeMinutes"]).toBeUndefined();
      expect(errorsOf({ minimumNoticeMinutes: 0 }, 0)["minimumNoticeMinutes"]).toBeUndefined();
    });

    it("keeps slots within 5–120 and the buffer within 0–120, whole numbers only", () => {
      expect(errorsOf({ slotMinutes: 4 })["slotMinutes"]?.key).toBe("RANGE");
      expect(errorsOf({ slotMinutes: 121 })["slotMinutes"]?.key).toBe("RANGE");
      expect(errorsOf({ slotMinutes: 12.5 })["slotMinutes"]?.key).toBe("RANGE");
      expect(errorsOf({ slotMinutes: 5 })["slotMinutes"]).toBeUndefined();
      expect(errorsOf({ bufferMinutes: 121 })["bufferMinutes"]?.key).toBe("RANGE");
      expect(errorsOf({ bufferMinutes: 0 })["bufferMinutes"]).toBeUndefined();
    });
  });

  it("keeps the no-show fee within 0–100%", () => {
    expect(errorsOf({ noShowFeePercent: 101 })["noShowFeePercent"]?.key).toBe("RANGE");
    expect(errorsOf({ noShowFeePercent: 0 })["noShowFeePercent"]).toBeUndefined();
    expect(errorsOf({ noShowFeePercent: 100 })["noShowFeePercent"]).toBeUndefined();
  });

  describe("points", () => {
    it("needs positive earn and redeem values", () => {
      expect(errorsOf({ pointsEarnAmount: 0 })["pointsEarnAmount"]).toEqual({
        key: "GREATER_THAN_ZERO",
      });
      expect(errorsOf({ pointsValuePerTen: -1 })["pointsValuePerTen"]).toEqual({
        key: "GREATER_THAN_ZERO",
      });
      expect(errorsOf({ pointsEarnAmount: 0.5 })["pointsEarnAmount"]).toBeUndefined();
    });

    it("keeps the minimum to redeem within 0–100000", () => {
      expect(errorsOf({ pointsMinToRedeem: 100_001 })["pointsMinToRedeem"]?.key).toBe("RANGE");
      expect(errorsOf({ pointsMinToRedeem: 0 })["pointsMinToRedeem"]).toBeUndefined();
    });

    it("needs a 1–100 value for a percentage limit", () => {
      const percent = (v: number | null) =>
        errorsOf({ pointsDiscountLimit: PointsDiscountLimit.Percent, pointsDiscountLimitValue: v })[
          "pointsDiscountLimitValue"
        ];
      expect(percent(null)?.key).toBe("RANGE");
      expect(percent(0)?.key).toBe("RANGE");
      expect(percent(101)?.key).toBe("RANGE");
      expect(percent(100)).toBeUndefined();
    });

    it("needs an amount above 0 for a fixed limit", () => {
      const fixed = (v: number | null) =>
        errorsOf({ pointsDiscountLimit: PointsDiscountLimit.Fixed, pointsDiscountLimitValue: v })[
          "pointsDiscountLimitValue"
        ];
      expect(fixed(null)).toEqual({ key: "GREATER_THAN_ZERO" });
      expect(fixed(0)).toEqual({ key: "GREATER_THAN_ZERO" });
      expect(fixed(250)).toBeUndefined();
    });

    it("ignores the discount value when there is no limit", () => {
      expect(
        errorsOf({ pointsDiscountLimit: PointsDiscountLimit.None, pointsDiscountLimitValue: null })[
          "pointsDiscountLimitValue"
        ],
      ).toBeUndefined();
    });
  });

  it("accepts only the four reminder times", () => {
    expect(errorsOf({ reminderMinutesBefore: 90 as never })["reminderMinutesBefore"]).toEqual({
      key: "INVALID_OPTION",
    });
    for (const m of [60, 120, 1440, 1560] as const) {
      expect(errorsOf({ reminderMinutesBefore: m })["reminderMinutesBefore"]).toBeUndefined();
    }
  });

  it("keeps the review delay within 0–1440, the alert threshold within 1–100, the review time within 1–1440", () => {
    expect(errorsOf({ reviewRequestDelayMinutes: 1441 })["reviewRequestDelayMinutes"]?.key).toBe(
      "RANGE",
    );
    expect(errorsOf({ reviewRequestDelayMinutes: 0 })["reviewRequestDelayMinutes"]).toBeUndefined();
    expect(errorsOf({ noShowAlertThreshold: 0 })["noShowAlertThreshold"]?.key).toBe("RANGE");
    expect(errorsOf({ noShowAlertThreshold: 101 })["noShowAlertThreshold"]?.key).toBe("RANGE");
    expect(errorsOf({ paymentReviewMinutes: 0 })["paymentReviewMinutes"]?.key).toBe("RANGE");
    expect(errorsOf({ paymentReviewMinutes: 1440 })["paymentReviewMinutes"]).toBeUndefined();
  });

  it("keeps at least one payment method on, reporting it on walletsEnabled", () => {
    expect(
      errorsOf({ instaPayEnabled: false, walletsEnabled: false, cardEnabled: false })[
        "walletsEnabled"
      ],
    ).toEqual({
      key: "PAYMENT_REQUIRED",
    });
    expect(
      errorsOf({ instaPayEnabled: false, walletsEnabled: true, cardEnabled: false })[
        "walletsEnabled"
      ],
    ).toBeUndefined();
    expect(
      errorsOf({ instaPayEnabled: true, walletsEnabled: false, cardEnabled: false })[
        "walletsEnabled"
      ],
    ).toBeUndefined();
    expect(
      errorsOf({ instaPayEnabled: false, walletsEnabled: false, cardEnabled: true })[
        "walletsEnabled"
      ],
    ).toBeUndefined();
  });

  describe("cancel reasons", () => {
    const reasons = (...names: Array<[string, string]>) =>
      names.map(([nameAr, nameEn]) => ({ id: null, nameAr, nameEn }));
    const run = (list: ReturnType<typeof reasons>) => {
      const draft = draftWith();
      draft.cancelReasons = list;
      return validateSettings(draft, CUTOFF);
    };

    it("needs 1–10 reasons", () => {
      expect(run([])["cancelReasons"]?.key).toBe("REASONS_COUNT");
      expect(
        run(Array.from({ length: 11 }, (_, i) => ({ id: null, nameAr: `ع${i}`, nameEn: `E${i}` })))[
          "cancelReasons"
        ]?.key,
      ).toBe("REASONS_COUNT");
      expect(run(reasons(["ع", "E"]))).toEqual({});
    });

    it("needs both names, reported per item like the server does", () => {
      const errors = run(reasons(["", "Emergency"], ["طارئ", "  "]));

      expect(errors["cancelReasons[0].nameAr"]).toEqual({ key: "REQUIRED" });
      expect(errors["cancelReasons[0].nameEn"]).toBeUndefined();
      expect(errors["cancelReasons[1].nameEn"]).toEqual({ key: "REQUIRED" });
    });

    it("limits a name to 50 characters", () => {
      const errors = run(reasons(["ع".repeat(51), "x".repeat(50)]));

      expect(errors["cancelReasons[0].nameAr"]).toEqual({ key: "MAX_LENGTH", params: { max: 50 } });
      expect(errors["cancelReasons[0].nameEn"]).toBeUndefined();
    });

    it("refuses duplicate names, ignoring case and spaces", () => {
      expect(run(reasons(["أ", "Other"], ["ب", " other "]))["cancelReasons"]).toEqual({
        key: "REASONS_DUPLICATE",
      });
      expect(run(reasons(["أ", "A"], ["أ ", "B"]))["cancelReasons"]).toEqual({
        key: "REASONS_DUPLICATE",
      });
    });
  });

  it("reports several problems at once", () => {
    const errors = errorsOf({
      slotMinutes: 1,
      noShowFeePercent: 500,
      instaPayEnabled: false,
      walletsEnabled: false,
      cardEnabled: false,
    });

    expect(Object.keys(errors).sort()).toEqual([
      "noShowFeePercent",
      "slotMinutes",
      "walletsEnabled",
    ]);
  });
});

describe("reasonNameError", () => {
  it("accepts a fresh name up to 50 characters", () => {
    expect(reasonNameError("Emergency", ["Other"])).toBeNull();
    expect(reasonNameError("x".repeat(50), [])).toBeNull();
  });

  it("needs a name", () => {
    expect(reasonNameError("   ", [])).toEqual({ key: "REQUIRED" });
  });

  it("limits it to 50 characters", () => {
    expect(reasonNameError("x".repeat(51), [])).toEqual({ key: "MAX_LENGTH", params: { max: 50 } });
  });

  it("refuses a name already in the list, ignoring case and spaces", () => {
    expect(reasonNameError(" other ", ["Other"])).toEqual({ key: "REASONS_DUPLICATE" });
  });
});
