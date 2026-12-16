import { describe, expect, it } from "vitest";

import { PointsDiscountLimit } from "../model/settings.model";
import { isDirty, toDraft, toUpdatePayload } from "./settings-payload.util";
import { settingsFixture } from "./settings.fixture";

describe("settings payload", () => {
  it("drops the read-only fields from the draft", () => {
    const draft = toDraft(settingsFixture());

    expect(draft).not.toHaveProperty("cancellationCutoffMinutes");
    expect(draft).not.toHaveProperty("updatedAt");
    expect(draft.slotMinutes).toBe(30);
  });

  it("copies the reasons, so editing the draft never touches the saved settings", () => {
    const data = settingsFixture();
    const draft = toDraft(data);

    draft.cancelReasons[0].nameEn = "Changed";

    expect(data.cancelReasons[0].nameEn).toBe("Change of plans");
  });

  it("sends every field of the page and none of the read-only ones", () => {
    const body = toUpdatePayload(toDraft(settingsFixture()));

    expect(Object.keys(body).sort()).toEqual(
      [
        "bookingWindowDays",
        "minimumNoticeMinutes",
        "slotMinutes",
        "bufferMinutes",
        "noShowFeePercent",
        "pointsEnabled",
        "pointsEarnAmount",
        "pointsValuePerTen",
        "pointsMinToRedeem",
        "pointsDiscountLimit",
        "pointsDiscountLimitValue",
        "pointsExpiry",
        "reminderMinutesBefore",
        "reviewRequestDelayMinutes",
        "cancelReasons",
        "noShowAlertEnabled",
        "noShowAlertThreshold",
        "instaPayEnabled",
        "cardEnabled",
        "walletsEnabled",
        "paymentReviewMinutes",
      ].sort(),
    );
  });

  it("keeps ids of existing reasons, null for new ones, and trims the names", () => {
    const draft = toDraft(settingsFixture());
    draft.cancelReasons = [
      { id: 1, nameAr: " تغيير ", nameEn: " Change of plans " },
      { id: null, nameAr: "طارئ", nameEn: "Emergency " },
    ];

    expect(toUpdatePayload(draft).cancelReasons).toEqual([
      { id: 1, nameAr: "تغيير", nameEn: "Change of plans" },
      { id: null, nameAr: "طارئ", nameEn: "Emergency" },
    ]);
  });

  it("sends a null discount value when there is no limit", () => {
    const draft = toDraft(settingsFixture());
    draft.pointsDiscountLimit = PointsDiscountLimit.None;
    draft.pointsDiscountLimitValue = 50; // left over from before

    expect(toUpdatePayload(draft).pointsDiscountLimitValue).toBeNull();
  });

  describe("isDirty", () => {
    it("is false for an untouched copy and true after an edit", () => {
      const saved = toDraft(settingsFixture());
      const draft = toDraft(settingsFixture());
      expect(isDirty(draft, saved)).toBe(false);

      draft.bufferMinutes = 15;
      expect(isDirty(draft, saved)).toBe(true);
    });

    it("ignores a leftover discount value and spaces around names", () => {
      const saved = toDraft(
        settingsFixture({
          pointsDiscountLimit: PointsDiscountLimit.None,
          pointsDiscountLimitValue: null,
        }),
      );
      const draft = toDraft(
        settingsFixture({
          pointsDiscountLimit: PointsDiscountLimit.None,
          pointsDiscountLimitValue: 50,
        }),
      );
      draft.cancelReasons[0].nameEn = " Change of plans ";

      expect(isDirty(draft, saved)).toBe(false);
    });

    it("sees a new reason, a removed one and a reorder", () => {
      const saved = toDraft(settingsFixture());

      const added = toDraft(settingsFixture());
      added.cancelReasons.push({ id: null, nameAr: "طارئ", nameEn: "Emergency" });
      const removed = toDraft(settingsFixture());
      removed.cancelReasons.pop();
      const reordered = toDraft(settingsFixture());
      reordered.cancelReasons.reverse();

      expect(isDirty(added, saved)).toBe(true);
      expect(isDirty(removed, saved)).toBe(true);
      expect(isDirty(reordered, saved)).toBe(true);
    });
  });
});
