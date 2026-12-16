import { Injectable, inject } from "@angular/core";
import { Observable, delay, throwError } from "rxjs";

import { MockDb } from "@core/mock/mock-db";
import { MOCK_DELAY_MS, mockReply } from "@core/mock/mock-responses";
import { isEmptyPolicyHtml, sanitizePolicyHtml } from "@core/mock/mock-settings";
import { NotificationService } from "@core/services/notification.service";
import { ApiErrors, ApiResponse } from "@shared/model/api_response.model";
import {
  PointsDiscountLimit,
  SETTINGS_LIMITS,
  SettingsData,
  SettingsPolicies,
  UpdatePoliciesPayload,
  UpdateSettingsPayload,
} from "../model/settings.model";
import { validateSettings } from "../utils/settings-validation.util";
import { ISettingsRepository } from "./settings.repository";
import { FieldError } from "../model/settings-view.model";
import { isoNow } from "../utils/settings-time.util";

/** The messages the real API answers 400 with (English only, keyed by the field's error). */
const MESSAGES: Record<string, (p?: Record<string, number>) => string> = {
  REQUIRED: () => "This field is required",
  RANGE: (p) => `Must be between ${p?.["min"]} and ${p?.["max"]}`,
  GREATER_THAN_ZERO: () => "Must be greater than 0",
  MAX_LENGTH: (p) => `Must be at most ${p?.["max"]} characters`,
  INVALID_OPTION: () => "Not an accepted value",
  WINDOW_ONLY_TODAY: () => "Only same-day booking (1 day) is available for now",
  NOTICE_BELOW_CUTOFF: () => "Minimum notice can't be shorter than the customer cancellation time",
  PAYMENT_REQUIRED: () => "At least one payment method must stay enabled",
  REASONS_COUNT: (p) => `Add between ${p?.["min"]} and ${p?.["max"]} reasons`,
  REASONS_DUPLICATE: () => "Reason names must be unique",
};

/**
 * In-memory implementation of {@link ISettingsRepository}.
 *
 * Reads from and writes to the shared {@link MockDb} (one settings record, one policies record) and
 * enforces the contract: the same validation as the server (400, errors keyed by field name, in the
 * `error.errors` shape the real interceptor reads), cancel reasons kept / added / deleted by `id`
 * with the list order as the display order, an `id` that doesn't exist → 400 on `cancelReasons`,
 * policies cleaned of scripts and empty editors saved as null. `cancellationCutoffMinutes` is
 * read-only and survives every save.
 */
@Injectable({ providedIn: "root" })
export class SettingsMockRepository implements ISettingsRepository {
  private readonly db = inject(MockDb);
  private readonly notify = inject(NotificationService);

  getSettings(): Observable<ApiResponse<SettingsData>> {
    const s = this.db.settings;
    return mockReply({ ...s, cancelReasons: s.cancelReasons.map((r) => ({ ...r })) });
  }

  updateSettings(payload: UpdateSettingsPayload): Observable<ApiResponse<null>> {
    const current = this.db.settings;
    const errors = this.errorsOf(payload, current.cancellationCutoffMinutes);
    if (Object.keys(errors).length) return this.invalid(errors);

    const cancelReasons = payload.cancelReasons.map((r) => {
      const id = r.id ?? this.db.nextCancelReasonId++;
      return { id, nameAr: r.nameAr.trim(), nameEn: r.nameEn.trim() };
    });

    const now = isoNow();
    this.db.settings = {
      ...current,
      ...payload,
      // the read-only values and the discount value (ignored when there is no limit)
      cancellationCutoffMinutes: current.cancellationCutoffMinutes,
      cardGatewayConfigured: current.cardGatewayConfigured,
      pointsDiscountLimitValue:
        payload.pointsDiscountLimit === PointsDiscountLimit.None
          ? null
          : payload.pointsDiscountLimitValue,
      cancelReasons,
      updatedAt: now,
    };
    this.db.policies = { ...this.db.policies, updatedAt: now };
    return mockReply(null, "Settings Updated Successfully");
  }

  getPolicies(): Observable<ApiResponse<SettingsPolicies>> {
    return mockReply({ ...this.db.policies });
  }

  updatePolicies(payload: UpdatePoliciesPayload): Observable<ApiResponse<null>> {
    const errors: ApiErrors = {};
    const clean: UpdatePoliciesPayload = {
      termsAr: null,
      termsEn: null,
      privacyPolicyAr: null,
      privacyPolicyEn: null,
    };

    for (const field of Object.keys(clean) as Array<keyof UpdatePoliciesPayload>) {
      const html = payload[field] ?? "";
      if (html.length > SETTINGS_LIMITS.policyMaxLength) {
        errors[field] = `Must be at most ${SETTINGS_LIMITS.policyMaxLength} characters`;
      } else {
        const safe = sanitizePolicyHtml(html);
        clean[field] = isEmptyPolicyHtml(safe) ? null : safe;
      }
    }
    if (Object.keys(errors).length) return this.invalid(errors);

    const now = isoNow();
    this.db.policies = { ...clean, updatedAt: now };
    this.db.settings = { ...this.db.settings, updatedAt: now };
    return mockReply(null, "Settings Updated Successfully");
  }

  // ----------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------

  /** The form rules plus the one only the server knows: a reason `id` that doesn't exist. */
  private errorsOf(payload: UpdateSettingsPayload, cutoff: number): ApiErrors {
    const found = validateSettings(payload, cutoff);
    const errors: ApiErrors = {};
    for (const [field, e] of Object.entries(found)) errors[field] = this.messageOf(e);

    const ids = new Set(this.db.settings.cancelReasons.map((r) => r.id));
    if (
      !errors["cancelReasons"] &&
      payload.cancelReasons.some((r) => r.id !== null && !ids.has(r.id))
    ) {
      errors["cancelReasons"] = "A cancel reason doesn't exist";
    }
    return errors;
  }

  private messageOf(e: FieldError): string {
    return (MESSAGES[e.key] ?? (() => e.key))(e.params);
  }

  /** 400 in the shape the interceptor reads (`error.errors`), with the toast it would show. */
  private invalid(errors: ApiErrors): Observable<never> {
    this.notify.warning("ERRORS.VALIDATION");
    return throwError(() =>
      Object.assign(new Error("Validation failed"), { status: 400, error: { errors } }),
    ).pipe(delay(MOCK_DELAY_MS)) as Observable<never>;
  }
}
