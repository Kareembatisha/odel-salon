/** The cards of the Settings page, in page order — also the entries of its left menu. */
export const SETTINGS_SECTIONS = [
  { id: "booking", labelKey: "SETTINGS.SECTIONS.BOOKING" },
  { id: "cancellation", labelKey: "SETTINGS.SECTIONS.CANCELLATION" },
  { id: "points", labelKey: "SETTINGS.SECTIONS.POINTS" },
  { id: "notifications", labelKey: "SETTINGS.SECTIONS.NOTIFICATIONS" },
  { id: "cancel-reasons", labelKey: "SETTINGS.SECTIONS.CANCEL_REASONS" },
  { id: "customers", labelKey: "SETTINGS.SECTIONS.CUSTOMERS" },
  { id: "payment", labelKey: "SETTINGS.SECTIONS.PAYMENT" },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];
