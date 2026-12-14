import { FormControl, FormGroup } from "@angular/forms";

/** A row of the preview: one detail as the customer app shows it. */
export interface PreviewRow {
  id: string;
  icon: string;
  label: string;
  value: string;
  /** `null` when the value isn't a valid link / number yet — shown as plain text. */
  href: string | null;
  ltr: boolean;
}

export interface PreviewSocial {
  id: SupportField;
  icon: string;
  label: string;
  href: string | null;
}

export type SupportForm = FormGroup<Record<SupportField, FormControl<string>>>;

/** One message card, formatted once per page and language. */
export interface SupportCard {
  id: number;
  customerId: number;
  customerName: string;
  message: string;
  isNew: boolean;
  /** "Nov 30, 2026, 11:15 AM" (Cairo). */
  date: string;
  phone: string;
  phoneHref: string | null;
  email: string;
  emailHref: string | null;
  /** "Handled by Mona Adel · Nov 28, 2026, 9:02 PM"; `null` while New. */
  handledText: string | null;
}

export type SupportLoadState = "loading" | "ready" | "failed";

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

/** The inbox tabs, in order. */
export type SupportTabKey = "all" | "new" | "handled";
