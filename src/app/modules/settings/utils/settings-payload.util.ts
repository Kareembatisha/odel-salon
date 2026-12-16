import {
  PointsDiscountLimit,
  SettingsData,
  SettingsDraft,
  UpdateSettingsPayload,
} from "../model/settings.model";

/** The editable copy of the settings (read-only fields dropped, reasons copied). */
export function toDraft(data: SettingsData): SettingsDraft {
  const { cancellationCutoffMinutes, cardGatewayConfigured, updatedAt, cancelReasons, ...editable } =
    data;
  return { ...editable, cancelReasons: cancelReasons.map((r) => ({ ...r })) };
}

/**
 * The body of PUT /settings: the whole draft, with names trimmed and the discount value null when
 * there is no limit (the server ignores it then, and the page may still hold an old number).
 */
export function toUpdatePayload(draft: SettingsDraft): UpdateSettingsPayload {
  return {
    ...draft,
    pointsDiscountLimitValue:
      draft.pointsDiscountLimit === PointsDiscountLimit.None
        ? null
        : draft.pointsDiscountLimitValue,
    cancelReasons: draft.cancelReasons.map((r) => ({
      id: r.id,
      nameAr: r.nameAr.trim(),
      nameEn: r.nameEn.trim(),
    })),
  };
}

/** True when the page holds something that isn't saved (drives "Save settings" and the leave warning). */
export function isDirty(draft: SettingsDraft, saved: SettingsDraft): boolean {
  return JSON.stringify(toUpdatePayload(draft)) !== JSON.stringify(toUpdatePayload(saved));
}
