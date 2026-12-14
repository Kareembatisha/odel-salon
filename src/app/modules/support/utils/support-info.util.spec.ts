import { describe, expect, it } from "vitest";

import { SupportInfo } from "../model/support.model";
import {
  isSupportDirty,
  supportFieldOf,
  toSupportDraft,
  toSupportPayload,
  validateSupport,
  validateSupportField,
} from "./support-info.util";
import { SupportDraft } from "../model/support-view.model";

const INFO: SupportInfo = {
  phone: "19999",
  whatsapp: null,
  email: "support@odelsalon.com",
  addressAr: null,
  addressEn: "12 90th Street",
  mapUrl: null,
  social: {
    facebook: "https://facebook.com/odelsalon",
    instagram: null,
    tiktok: null,
    x: null,
    youtube: null,
    snapchat: null,
  },
};

describe("support info util", () => {
  it("turns the saved details into text fields: not set is an empty box", () => {
    const draft = toSupportDraft(INFO);
    expect(draft.phone).toBe("19999");
    expect(draft.whatsapp).toBe("");
    expect(draft.facebook).toBe("https://facebook.com/odelsalon");
    expect(draft.instagram).toBe("");
  });

  it("builds the payload: trimmed, and an empty box is null", () => {
    const draft: SupportDraft = {
      ...toSupportDraft(INFO),
      phone: "  19999 ",
      email: "",
      instagram: " https://instagram.com/odelsalon ",
    };
    const payload = toSupportPayload(draft);

    expect(payload.phone).toBe("19999");
    expect(payload.email).toBeNull();
    expect(payload.social.instagram).toBe("https://instagram.com/odelsalon");
    expect(payload.social.x).toBeNull();
  });

  it("round-trips: draft → payload → draft", () => {
    expect(toSupportDraft(toSupportPayload(toSupportDraft(INFO)))).toEqual(toSupportDraft(INFO));
  });

  it("is dirty only when a value really changed (spaces don't count)", () => {
    const a = toSupportDraft(INFO);
    expect(isSupportDirty(a, { ...a, phone: " 19999 " })).toBe(false);
    expect(isSupportDirty(a, { ...a, phone: "19998" })).toBe(true);
  });

  it("accepts an empty field and the contract's phone format", () => {
    expect(validateSupportField("phone", "")).toBeNull();
    for (const ok of ["19999", "+201001234567", "+20 100 123-4567"]) {
      expect(validateSupportField("whatsapp", ok)).toBeNull();
    }
  });

  it("rejects a phone with letters, a misplaced + or more than 20 characters", () => {
    expect(validateSupportField("phone", "call me")).toBe("SUPPORT.ERRORS.PHONE_INVALID");
    expect(validateSupportField("phone", "20+100")).toBe("SUPPORT.ERRORS.PHONE_INVALID");
    expect(validateSupportField("phone", "1".repeat(21))).toBe("SUPPORT.ERRORS.PHONE_LENGTH");
  });

  it("checks the email, the addresses and the links", () => {
    expect(validateSupportField("email", "not-an-email")).toBe("SUPPORT.ERRORS.EMAIL_INVALID");
    expect(validateSupportField("email", "a@b.co")).toBeNull();
    expect(validateSupportField("addressEn", "x".repeat(301))).toBe(
      "SUPPORT.ERRORS.ADDRESS_LENGTH",
    );
    expect(validateSupportField("mapUrl", "maps.google.com")).toBe("SUPPORT.ERRORS.URL_INVALID");
    expect(validateSupportField("instagram", "https://instagram.com/x")).toBeNull();
    expect(validateSupportField("x", `https://x.com/${"a".repeat(500)}`)).toBe(
      "SUPPORT.ERRORS.URL_LENGTH",
    );
  });

  it("lists only the fields that have a problem", () => {
    const errors = validateSupport({ ...toSupportDraft(INFO), email: "bad", tiktok: "nope" });
    expect(Object.keys(errors).sort()).toEqual(["email", "tiktok"]);
  });

  it("maps the server's field names to the form's", () => {
    expect(supportFieldOf("Email")).toBe("email");
    expect(supportFieldOf("AddressAr")).toBe("addressAr");
    expect(supportFieldOf("MapUrl")).toBe("mapUrl");
    expect(supportFieldOf("Social.Instagram")).toBe("instagram");
    expect(supportFieldOf("Social.X")).toBe("x");
    expect(supportFieldOf("Unknown")).toBeNull();
  });
});
