/**
 * settings.model.ts — data contracts for the Settings feature.
 * Mirrors API Contract — Settings (GET / PUT /settings) and its policies pair
 * (GET / PUT /settings/policies). Salon-wide: one record for all branches.
 *
 * Booking card values are live (`minimumNoticeMinutes`, `slotMinutes`, `bufferMinutes`); every other
 * section is stored only for now (no effect until each one is connected).
 */

/** `pointsDiscountLimit` — how much of a booking points may pay for. */
export enum PointsDiscountLimit {
  /** No limit; `pointsDiscountLimitValue` is null. */
  None = 0,
  /** A percentage of the booking (1–100). */
  Percent = 1,
  /** A fixed amount in EGP (> 0). */
  Fixed = 2,
}

/** `pointsExpiry`. */
export enum PointsExpiry {
  Never = 0,
  After6Months = 1,
  After12Months = 2,
}

/** `reminderMinutesBefore` — the only values the server accepts. */
export const REMINDER_OPTIONS = [60, 120, 1440, 1560] as const;
export type ReminderMinutes = (typeof REMINDER_OPTIONS)[number];

/**
 * `bookingWindowDays` options. Only 1 (same day) is accepted for now: 7 / 14 / 30 are shown
 * disabled ("coming soon") until advance booking is available.
 */
export const BOOKING_WINDOW_OPTIONS: ReadonlyArray<{ days: number; available: boolean }> = [
  { days: 1, available: true },
  { days: 7, available: false },
  { days: 14, available: false },
  { days: 30, available: false },
];

/** A cancel reason the customer can pick; the list order is the display order. */
export interface CancelReason {
  id: number;
  nameAr: string;
  nameEn: string;
}

/** A reason as it is edited and sent: `id` is null for a new one (+ Add reason). */
export interface CancelReasonDraft {
  id: number | null;
  nameAr: string;
  nameEn: string;
}

/** GET /settings → data. */
export interface SettingsData {
  /** Only 1 is accepted for now. */
  bookingWindowDays: number;
  /** Bookings can't be made closer than this to the start time. 0–1440. */
  minimumNoticeMinutes: number;
  /** Customers see times every N minutes. 5–120. */
  slotMinutes: number;
  /** Cleaning time after each in-branch session (not for home visits). 0–120. */
  bufferMinutes: number;
  /** READ-ONLY (never sent): customers can cancel until this long before the booking. Floor of the minimum notice. */
  cancellationCutoffMinutes: number;
  /** Share of the price a customer who doesn't show up loses. 0–100. */
  noShowFeePercent: number;
  pointsEnabled: boolean;
  /** EGP paid for 1 point. > 0. */
  pointsEarnAmount: number;
  /** EGP off for 10 points. > 0. */
  pointsValuePerTen: number;
  /** Minimum points to redeem. 0–100000. */
  pointsMinToRedeem: number;
  pointsDiscountLimit: PointsDiscountLimit;
  /** Null when the limit is None. Percent: 1–100, Fixed: > 0 EGP. */
  pointsDiscountLimitValue: number | null;
  pointsExpiry: PointsExpiry;
  reminderMinutesBefore: ReminderMinutes;
  /** 0–1440. */
  reviewRequestDelayMinutes: number;
  /** In display order. */
  cancelReasons: CancelReason[];
  noShowAlertEnabled: boolean;
  /** Missed bookings before the alert. 1–100. */
  noShowAlertThreshold: number;
  instaPayEnabled: boolean;
  walletsEnabled: boolean;
  /** Card payments (Visa / Mastercard / Meeza) via Paymob. */
  cardEnabled: boolean;
  /** READ-ONLY (never sent): the Paymob keys are set up on the server. */
  cardGatewayConfigured: boolean;
  /** After this the payment shows as "late"; nothing is cancelled. Card payments never enter review. 1–1440. */
  paymentReviewMinutes: number;
  /** UTC ISO of the last save (the "All saved" badge); null if never saved. */
  updatedAt: string | null;
}

/** What the page edits: the settings without the read-only fields, reasons possibly new. */
export type SettingsDraft = Omit<
  SettingsData,
  "cancellationCutoffMinutes" | "cardGatewayConfigured" | "updatedAt" | "cancelReasons"
> & { cancelReasons: CancelReasonDraft[] };

/** PUT /settings — every field, every time (the whole page). */
export type UpdateSettingsPayload = SettingsDraft;

/** GET /settings/policies → data. `null` = not written yet. */
export interface SettingsPolicies {
  termsAr: string | null;
  termsEn: string | null;
  privacyPolicyAr: string | null;
  privacyPolicyEn: string | null;
  /** UTC ISO of the last save of any setting. */
  updatedAt: string | null;
}

/** PUT /settings/policies — all 4 every time; empty or null clears a field. */
export type UpdatePoliciesPayload = Omit<SettingsPolicies, "updatedAt">;

/** Server limits (HTTP 400 outside them) — the form checks the same ranges first. */
export const SETTINGS_LIMITS = {
  minimumNoticeMinutes: { min: 0, max: 1440 },
  slotMinutes: { min: 5, max: 120 },
  bufferMinutes: { min: 0, max: 120 },
  noShowFeePercent: { min: 0, max: 100 },
  pointsMinToRedeem: { min: 0, max: 100_000 },
  pointsDiscountPercent: { min: 1, max: 100 },
  reviewRequestDelayMinutes: { min: 0, max: 1440 },
  noShowAlertThreshold: { min: 1, max: 100 },
  paymentReviewMinutes: { min: 1, max: 1440 },
  cancelReasons: { minCount: 1, maxCount: 10, nameMaxLength: 50 },
  /** Per field of the policies (the server answers 400 above it). */
  policyMaxLength: 200_000,
} as const;
