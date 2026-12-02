import {
  CancelReasonDraft,
  PointsDiscountLimit,
  REMINDER_OPTIONS,
  SETTINGS_LIMITS as L,
  SettingsDraft,
} from "../model/settings.model";

/** A problem with one field: a translation key under `SETTINGS.ERRORS` and its parameters. */
export interface FieldError {
  key: string;
  params?: Record<string, number>;
}

/**
 * Errors by field name — the same keys the server answers 400 with (`minimumNoticeMinutes`,
 * `walletsEnabled`, `cancelReasons`, `cancelReasons[0].nameAr`), so a server error and a form error
 * land on the same field. An empty object means the draft can be sent.
 */
export type SettingsErrors = Record<string, FieldError>;

const isWhole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

function checkRange(
  errors: SettingsErrors,
  field: string,
  value: unknown,
  range: { min: number; max: number },
): void {
  if (!isWhole(value) || value < range.min || value > range.max) {
    errors[field] = { key: "RANGE", params: { min: range.min, max: range.max } };
  }
}

function positive(errors: SettingsErrors, field: string, value: unknown): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    errors[field] = { key: "GREATER_THAN_ZERO" };
  }
}

function validateReasons(errors: SettingsErrors, reasons: CancelReasonDraft[]): void {
  const { minCount, maxCount, nameMaxLength } = L.cancelReasons;
  if (reasons.length < minCount || reasons.length > maxCount) {
    errors["cancelReasons"] = { key: "REASONS_COUNT", params: { min: minCount, max: maxCount } };
    return;
  }

  reasons.forEach((r, i) => {
    for (const field of ["nameAr", "nameEn"] as const) {
      const name = r[field].trim();
      if (!name) errors[`cancelReasons[${i}].${field}`] = { key: "REQUIRED" };
      else if (name.length > nameMaxLength) {
        errors[`cancelReasons[${i}].${field}`] = {
          key: "MAX_LENGTH",
          params: { max: nameMaxLength },
        };
      }
    }
  });

  // No duplicate names, case-insensitive, per language.
  for (const field of ["nameAr", "nameEn"] as const) {
    const seen = new Set<string>();
    for (const r of reasons) {
      const name = r[field].trim().toLowerCase();
      if (!name) continue;
      if (seen.has(name)) {
        errors["cancelReasons"] = { key: "REASONS_DUPLICATE" };
        return;
      }
      seen.add(name);
    }
  }
}

/**
 * The server's rules for PUT /settings, checked before sending.
 * @param cancellationCutoffMinutes read-only value from GET /settings — the floor of the minimum notice.
 */
export function validateSettings(
  draft: SettingsDraft,
  cancellationCutoffMinutes: number,
): SettingsErrors {
  const errors: SettingsErrors = {};

  if (draft.bookingWindowDays !== 1) errors["bookingWindowDays"] = { key: "WINDOW_ONLY_TODAY" };

  checkRange(errors, "minimumNoticeMinutes", draft.minimumNoticeMinutes, L.minimumNoticeMinutes);
  if (!errors["minimumNoticeMinutes"] && draft.minimumNoticeMinutes < cancellationCutoffMinutes) {
    errors["minimumNoticeMinutes"] = {
      key: "NOTICE_BELOW_CUTOFF",
      params: { min: cancellationCutoffMinutes },
    };
  }
  checkRange(errors, "slotMinutes", draft.slotMinutes, L.slotMinutes);
  checkRange(errors, "bufferMinutes", draft.bufferMinutes, L.bufferMinutes);
  checkRange(errors, "noShowFeePercent", draft.noShowFeePercent, L.noShowFeePercent);

  positive(errors, "pointsEarnAmount", draft.pointsEarnAmount);
  positive(errors, "pointsValuePerTen", draft.pointsValuePerTen);
  checkRange(errors, "pointsMinToRedeem", draft.pointsMinToRedeem, L.pointsMinToRedeem);

  if (draft.pointsDiscountLimit === PointsDiscountLimit.Percent) {
    checkRange(
      errors,
      "pointsDiscountLimitValue",
      draft.pointsDiscountLimitValue,
      L.pointsDiscountPercent,
    );
  } else if (draft.pointsDiscountLimit === PointsDiscountLimit.Fixed) {
    positive(errors, "pointsDiscountLimitValue", draft.pointsDiscountLimitValue);
  }

  if (!REMINDER_OPTIONS.includes(draft.reminderMinutesBefore)) {
    errors["reminderMinutesBefore"] = { key: "INVALID_OPTION" };
  }
  checkRange(
    errors,
    "reviewRequestDelayMinutes",
    draft.reviewRequestDelayMinutes,
    L.reviewRequestDelayMinutes,
  );

  checkRange(errors, "noShowAlertThreshold", draft.noShowAlertThreshold, L.noShowAlertThreshold);

  if (!draft.instaPayEnabled && !draft.walletsEnabled) {
    errors["walletsEnabled"] = { key: "PAYMENT_REQUIRED" };
  }
  checkRange(errors, "paymentReviewMinutes", draft.paymentReviewMinutes, L.paymentReviewMinutes);

  validateReasons(errors, draft.cancelReasons);

  return errors;
}

/**
 * The problem with one cancel-reason name being typed, or `null` when it is fine: required, at most
 * 50 characters, and different (ignoring case and spaces) from the names already in the list.
 */
export function reasonNameError(name: string, others: string[]): FieldError | null {
  const clean = name.trim();
  if (!clean) return { key: "REQUIRED" };
  if (clean.length > L.cancelReasons.nameMaxLength) {
    return { key: "MAX_LENGTH", params: { max: L.cancelReasons.nameMaxLength } };
  }
  const lower = clean.toLowerCase();
  if (others.some((o) => o.trim().toLowerCase() === lower)) return { key: "REASONS_DUPLICATE" };
  return null;
}
