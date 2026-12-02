import { describe, expect, it } from "vitest";

import {
  isBlankHtml,
  isPoliciesDirty,
  toPoliciesDraft,
  toPoliciesPayload,
  validatePolicies,
} from "./settings-policies.util";

const policies = (over = {}) => ({
  termsAr: "<p>أ</p>",
  termsEn: "<p>T</p>",
  privacyPolicyAr: null,
  privacyPolicyEn: "<p>P</p>",
  updatedAt: "2026-11-26T10:20:00Z",
  ...over,
});

describe("isBlankHtml", () => {
  it("is true for an editor left empty", () => {
    for (const html of [
      null,
      undefined,
      "",
      "  ",
      "<p><br></p>",
      "<p>&nbsp;</p>",
      "<p></p><p> </p>",
    ]) {
      expect(isBlankHtml(html)).toBe(true);
    }
  });

  it("is false for text or an image", () => {
    expect(isBlankHtml("<p>Hi</p>")).toBe(false);
    expect(isBlankHtml('<p><img src="https://x/y.png"></p>')).toBe(false);
  });
});

describe("policies draft", () => {
  it("turns 'not written yet' (null) into an empty editor", () => {
    expect(toPoliciesDraft(policies()).privacyPolicyAr).toBe("");
  });

  it("sends all four fields, a blank editor as an empty string", () => {
    const body = toPoliciesPayload({ ...toPoliciesDraft(policies()), termsEn: "<p><br></p>" });

    expect(Object.keys(body).sort()).toEqual([
      "privacyPolicyAr",
      "privacyPolicyEn",
      "termsAr",
      "termsEn",
    ]);
    expect(body).toMatchObject({ termsEn: "", privacyPolicyAr: "", termsAr: "<p>أ</p>" });
  });

  it("is dirty only when a document really changed — an editor that went from nothing to blank isn't", () => {
    const saved = toPoliciesDraft(policies());

    expect(isPoliciesDirty({ ...saved }, saved)).toBe(false);
    expect(isPoliciesDirty({ ...saved, privacyPolicyAr: "<p><br></p>" }, saved)).toBe(false);
    expect(isPoliciesDirty({ ...saved, termsEn: "<p>Changed</p>" }, saved)).toBe(true);
    expect(isPoliciesDirty({ ...saved, termsEn: "<p><br></p>" }, saved)).toBe(true); // cleared on purpose
  });

  it("allows up to 200,000 characters per document and names the field that has more", () => {
    const saved = toPoliciesDraft(policies());

    expect(validatePolicies({ ...saved, termsEn: "x".repeat(200_000) })).toEqual({});
    expect(validatePolicies({ ...saved, termsAr: "x".repeat(200_001) })).toEqual({
      termsAr: { key: "MAX_LENGTH", params: { max: 200_000 } },
    });
  });
});
