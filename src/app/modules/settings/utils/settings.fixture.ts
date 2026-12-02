import { PointsDiscountLimit, PointsExpiry, SettingsData } from "../model/settings.model";

/** The example of the API contract (GET /settings → data). */
export const settingsFixture = (over: Partial<SettingsData> = {}): SettingsData => ({
  bookingWindowDays: 1,
  minimumNoticeMinutes: 30,
  slotMinutes: 30,
  bufferMinutes: 0,
  cancellationCutoffMinutes: 30,
  noShowFeePercent: 20,
  pointsEnabled: false,
  pointsEarnAmount: 10,
  pointsValuePerTen: 1,
  pointsMinToRedeem: 100,
  pointsDiscountLimit: PointsDiscountLimit.Percent,
  pointsDiscountLimitValue: 50,
  pointsExpiry: PointsExpiry.Never,
  reminderMinutesBefore: 120,
  reviewRequestDelayMinutes: 30,
  cancelReasons: [
    { id: 1, nameAr: "تغيير في الخطط", nameEn: "Change of plans" },
    { id: 2, nameAr: "حجزت بالخطأ", nameEn: "Booked by mistake" },
    { id: 3, nameAr: "أريد وقتًا آخر", nameEn: "Want another time" },
    { id: 4, nameAr: "أخرى", nameEn: "Other" },
  ],
  noShowAlertEnabled: true,
  noShowAlertThreshold: 3,
  instaPayEnabled: true,
  walletsEnabled: true,
  paymentReviewMinutes: 30,
  updatedAt: "2026-11-26T10:15:00Z",
  ...over,
});
