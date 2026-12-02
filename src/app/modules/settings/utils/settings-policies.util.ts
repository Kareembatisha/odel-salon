import { SETTINGS_LIMITS, SettingsPolicies, UpdatePoliciesPayload } from "../model/settings.model";
import { FieldError } from "./settings-validation.util";

/** The four editors of the Terms / Privacy policy tab, in page order. */
export const POLICY_FIELDS = ["termsEn", "termsAr", "privacyPolicyEn", "privacyPolicyAr"] as const;
export type PolicyField = (typeof POLICY_FIELDS)[number];

/** What the page edits: one HTML string per editor ("" = nothing written). */
export type PoliciesDraft = Record<PolicyField, string>;

/**
 * True for an editor left empty: no text and no image — `""`, `<p><br></p>`, `<p>&nbsp;</p>`, spaces.
 * (The server saves such an editor as null; the page treats it the same way, so an untouched editor
 * never looks edited.)
 */
export function isBlankHtml(html: string | null | undefined): boolean {
  if (!html) return true;
  const text = html
    .replace(/<img\b[^>]*>/gi, "x") // an image is content
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|\s/g, "");
  return text.length === 0;
}

/** `null` (not written yet) becomes "" in the editor. */
export function toPoliciesDraft(p: SettingsPolicies): PoliciesDraft {
  return {
    termsEn: p.termsEn ?? "",
    termsAr: p.termsAr ?? "",
    privacyPolicyEn: p.privacyPolicyEn ?? "",
    privacyPolicyAr: p.privacyPolicyAr ?? "",
  };
}

/** The body of PUT /settings/policies: all four fields, a blank editor sent as "" (the server clears it). */
export function toPoliciesPayload(draft: PoliciesDraft): UpdatePoliciesPayload {
  const field = (html: string): string => (isBlankHtml(html) ? "" : html);
  return {
    termsAr: field(draft.termsAr),
    termsEn: field(draft.termsEn),
    privacyPolicyAr: field(draft.privacyPolicyAr),
    privacyPolicyEn: field(draft.privacyPolicyEn),
  };
}

/** True when an editor holds something that isn't saved (a blank editor equals a never-written one). */
export function isPoliciesDirty(draft: PoliciesDraft, saved: PoliciesDraft): boolean {
  return JSON.stringify(toPoliciesPayload(draft)) !== JSON.stringify(toPoliciesPayload(saved));
}

/** The server's rule, checked first: at most 200,000 characters per field. Errors are keyed by field. */
export function validatePolicies(draft: PoliciesDraft): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {};
  for (const f of POLICY_FIELDS) {
    if (draft[f].length > SETTINGS_LIMITS.policyMaxLength) {
      errors[f] = { key: "MAX_LENGTH", params: { max: SETTINGS_LIMITS.policyMaxLength } };
    }
  }
  return errors;
}
