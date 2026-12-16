import {
  PointsDiscountLimit,
  PointsExpiry,
  SettingsData,
  SettingsPolicies,
} from "@modules/settings/model/settings.model";

/** Settings the mock starts with (the values of the Settings page design). */
export function buildSettingsSeed(): SettingsData {
  return {
    bookingWindowDays: 1,
    minimumNoticeMinutes: 60,
    slotMinutes: 30,
    bufferMinutes: 15,
    cancellationCutoffMinutes: 30,
    noShowFeePercent: 20,
    pointsEnabled: true,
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
    cardEnabled: true,
    cardGatewayConfigured: true,
    paymentReviewMinutes: 30,
    updatedAt: "2026-11-26T10:15:00Z",
  };
}

/** Policies the mock starts with — the privacy policy in Arabic isn't written yet (null). */
export function buildPoliciesSeed(): SettingsPolicies {
  return {
    termsAr: '<h2 dir="rtl">الشروط والأحكام</h2><p dir="rtl">الدفع الكامل مطلوب مقدمًا.</p>',
    termsEn: "<h2>Terms &amp; Conditions</h2><p>Full payment is required up front.</p>",
    privacyPolicyAr: null,
    privacyPolicyEn: "<h2>Privacy Policy</h2><ul><li>We never share your phone number.</li></ul>",
    updatedAt: "2026-11-26T10:20:00Z",
  };
}

/**
 * What the real server does to a saved policy: scripts, iframes, event attributes (`onclick…`) and
 * `javascript:` / `data:` links are removed, formatting is kept. (A regex pass is enough for a mock.)
 */
export function sanitizePolicyHtml(html: string): string {
  return html
    .replace(/<\s*(script|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed)\b[^>]*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(href|src)\s*=\s*("|')\s*(javascript|data):[^"']*\2/gi, "");
}

/** An editor left empty (`<p><br></p>`, spaces, a lone `<br>`) is saved as null. */
export function isEmptyPolicyHtml(html: string): boolean {
  const text = html
    .replace(/<img\b[^>]*>/gi, "x") // an image is content
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|\s/g, "");
  return text.length === 0;
}
