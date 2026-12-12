/**
 * Help & Support (admin): the contact details the customer app shows (`/settings/support`) and the
 * messages customers send from it (`/support-messages`), as the API contract describes them.
 */

/** `status` of a support message. */
export enum SupportMessageStatus {
  New = 0,
  Handled = 1,
}

export interface SupportMessage {
  id: number;
  message: string;
  status: SupportMessageStatus;
  customerId: number;
  customerName: string;
  email: string;
  countryCode: string;
  phoneNumber: string;
  /** UTC ISO. */
  createdAt: string;
  /** UTC ISO; `null` while New. Kept from the first time it was handled. */
  handledAt: string | null;
  handledByName: string | null;
}

/** Query of `GET /support-messages`. */
export interface SupportMessagesQuery {
  /** Omit = all. */
  status?: SupportMessageStatus;
  /** Matches the customer's name, email, phone or the message text. */
  search?: string;
  pageNumber: number;
  pageSize: number;
}

/** The tab counts of `meta.additionalData` (they follow the search, not the status filter). */
export interface SupportMessagesSummary {
  newCount: number;
  handledCount: number;
}

export interface SupportMessageIdsRequest {
  ids: number[];
}

/** Every link the customer app can show; `null` = not set (hidden in the app). */
export interface SupportSocial {
  facebook: string | null;
  instagram: string | null;
  tiktok: string | null;
  x: string | null;
  youtube: string | null;
  snapchat: string | null;
}

/** `GET /settings/support` and the body of `PUT /settings/support` — the same shape. */
export interface SupportInfo {
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  addressAr: string | null;
  addressEn: string | null;
  mapUrl: string | null;
  social: SupportSocial;
}

/** Limits of `PUT /settings/support`. */
export const SUPPORT_LIMITS = {
  phone: 20,
  email: 256,
  address: 300,
  url: 500,
} as const;
