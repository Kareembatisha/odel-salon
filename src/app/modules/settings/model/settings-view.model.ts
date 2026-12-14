/** The reason being added (`index` null) or edited, as typed so far. */
export interface ReasonEditor {
  index: number | null;
  nameAr: string;
  nameEn: string;
}

/** The two pages of Settings: the cards, and the Terms / Privacy policy editors. */
export type SettingsTab = "settings" | "policies";

/** What the badge next to "Save settings" says. */
export type SaveBadge = "unsaved" | "saved" | "never";

/** Where the page is: first read in flight, ready to edit, or the read failed (retry). */
export type SettingsLoadState = "loading" | "ready" | "failed";

/**
 * A problem to show under a field: one of ours (a key under `SETTINGS.ERRORS` + params, translated
 * by the page) or the server's own text (English only — shown as it came).
 */
export type SettingsFormError = FieldError | { text: string };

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

/** One of the four policy editors (the `PolicyField` union is in the model; this list orders it). */
export type PolicyField = "termsEn" | "termsAr" | "privacyPolicyEn" | "privacyPolicyAr";

/** What the page edits: one HTML string per editor ("" = nothing written). */
export type PoliciesDraft = Record<PolicyField, string>;
