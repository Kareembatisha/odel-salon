import { SUPPORT_LIMITS, SupportInfo } from "../model/support.model";

/** The form's fields, all text: an empty box is a field that is not set. */
export interface SupportDraft {
  phone: string;
  whatsapp: string;
  email: string;
  addressAr: string;
  addressEn: string;
  mapUrl: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  x: string;
  youtube: string;
  snapchat: string;
}

export type SupportField = keyof SupportDraft;

export const SUPPORT_SOCIAL_FIELDS = [
  "facebook",
  "instagram",
  "tiktok",
  "x",
  "youtube",
  "snapchat",
] as const;

export function toSupportDraft(info: SupportInfo): SupportDraft {
  return {
    phone: info.phone ?? "",
    whatsapp: info.whatsapp ?? "",
    email: info.email ?? "",
    addressAr: info.addressAr ?? "",
    addressEn: info.addressEn ?? "",
    mapUrl: info.mapUrl ?? "",
    facebook: info.social?.facebook ?? "",
    instagram: info.social?.instagram ?? "",
    tiktok: info.social?.tiktok ?? "",
    x: info.social?.x ?? "",
    youtube: info.social?.youtube ?? "",
    snapchat: info.social?.snapchat ?? "",
  };
}

const orNull = (value: string): string | null => value.trim() || null;

/** The body of `PUT /settings/support`: trimmed, an empty box is `null` (hidden in the app). */
export function toSupportPayload(d: SupportDraft): SupportInfo {
  return {
    phone: orNull(d.phone),
    whatsapp: orNull(d.whatsapp),
    email: orNull(d.email),
    addressAr: orNull(d.addressAr),
    addressEn: orNull(d.addressEn),
    mapUrl: orNull(d.mapUrl),
    social: {
      facebook: orNull(d.facebook),
      instagram: orNull(d.instagram),
      tiktok: orNull(d.tiktok),
      x: orNull(d.x),
      youtube: orNull(d.youtube),
      snapchat: orNull(d.snapchat),
    },
  };
}

/** Same values once trimmed — what "unsaved" means. */
export function isSupportDirty(a: SupportDraft, b: SupportDraft): boolean {
  return (Object.keys(a) as SupportField[]).some((key) => a[key].trim() !== b[key].trim());
}

const PHONE = /^\+?[0-9][0-9\s-]*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL = /^https?:\/\/\S+$/i;

/** Translation key of what is wrong with a field, or `null` when it is fine (empty is always fine). */
export function validateSupportField(field: SupportField, raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  switch (field) {
    case "phone":
    case "whatsapp":
      if (value.length > SUPPORT_LIMITS.phone) return "SUPPORT.ERRORS.PHONE_LENGTH";
      return PHONE.test(value) ? null : "SUPPORT.ERRORS.PHONE_INVALID";
    case "email":
      if (value.length > SUPPORT_LIMITS.email) return "SUPPORT.ERRORS.EMAIL_LENGTH";
      return EMAIL.test(value) ? null : "SUPPORT.ERRORS.EMAIL_INVALID";
    case "addressAr":
    case "addressEn":
      return value.length > SUPPORT_LIMITS.address ? "SUPPORT.ERRORS.ADDRESS_LENGTH" : null;
    default:
      if (value.length > SUPPORT_LIMITS.url) return "SUPPORT.ERRORS.URL_LENGTH";
      return URL.test(value) ? null : "SUPPORT.ERRORS.URL_INVALID";
  }
}

/** Every field's problem (only the ones that have one). */
export function validateSupport(draft: SupportDraft): Partial<Record<SupportField, string>> {
  const errors: Partial<Record<SupportField, string>> = {};
  for (const field of Object.keys(draft) as SupportField[]) {
    const key = validateSupportField(field, draft[field]);
    if (key) errors[field] = key;
  }
  return errors;
}

/** The server's field name (`Email`, `Social.Instagram`) → the form's field, or `null` if unknown. */
export function supportFieldOf(serverField: string): SupportField | null {
  const name = serverField.replace(/^Social\./i, "");
  const lower = name.charAt(0).toLowerCase() + name.slice(1);
  const known: SupportField[] = [
    "phone",
    "whatsapp",
    "email",
    "addressAr",
    "addressEn",
    "mapUrl",
    ...SUPPORT_SOCIAL_FIELDS,
  ];
  return known.find((f) => f.toLowerCase() === lower.toLowerCase()) ?? null;
}
