import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from "@angular/forms";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { HasUnsavedChanges } from "@core/guards/unsaved-changes.guard";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { FloatLabelInput } from "@shared/components/float-label-input/float-label-input";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { SupportInfoService } from "../../service/support-info.service";
import {
  SUPPORT_SOCIAL_FIELDS,
  SupportDraft,
  SupportField,
  isSupportDirty,
  supportFieldOf,
  toSupportDraft,
  toSupportPayload,
  validateSupportField,
} from "../../utils/support-info.util";

/** A row of the preview: one detail as the customer app shows it. */
interface PreviewRow {
  id: string;
  icon: string;
  label: string;
  value: string;
  /** `null` when the value isn't a valid link / number yet — shown as plain text. */
  href: string | null;
  ltr: boolean;
}

interface PreviewSocial {
  id: SupportField;
  icon: string;
  label: string;
  href: string | null;
}

/** The icon of each social page (PrimeIcons has none for Snapchat). */
const SOCIAL_ICONS: Record<(typeof SUPPORT_SOCIAL_FIELDS)[number], string> = {
  facebook: "pi pi-facebook",
  instagram: "pi pi-instagram",
  tiktok: "pi pi-tiktok",
  x: "pi pi-twitter",
  youtube: "pi pi-youtube",
  snapchat: "pi pi-camera",
};

type SupportForm = FormGroup<Record<SupportField, FormControl<string>>>;

const FIELDS: SupportField[] = [
  "phone",
  "whatsapp",
  "email",
  "addressAr",
  "addressEn",
  "mapUrl",
  ...SUPPORT_SOCIAL_FIELDS,
];

/**
 * Contact info (`/main/support/contact`) — the details the customer app shows under Help & support:
 * phone, WhatsApp, email, the address in both languages, a map link and the social pages.
 *
 * One form, saved as a whole (`PUT /settings/support`); an empty box hides that detail in the app.
 * Our own checks mirror the contract's limits and show on a field after it was touched or after the
 * first Save attempt; the server's 400 shows on the field it names until that field is edited.
 * Leaving with unsaved edits asks first (route guard + dialog), and closing the tab gets the
 * browser's own warning. Without Setting.Edit the form is read-only.
 */
@Component({
  selector: "app-support-contact",
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslateModule,
    PageHeaderComponent,
    FloatLabelInput,
    AppButtonComponent,
    FailedStateComponent,
    SkeletonComponent,
    ConfirmModalComponent,
  ],
  templateUrl: "./support-contact.html",
  styleUrl: "./support-contact.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupportContact implements OnInit, HasUnsavedChanges {
  private readonly service = inject(SupportInfoService);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly loadState = this.service.loadState;
  protected readonly saving = this.service.saving;
  protected readonly canEdit = this.service.canEdit;

  protected readonly form: SupportForm = new FormGroup(
    Object.fromEntries(
      FIELDS.map((field) => [
        field,
        new FormControl("", {
          nonNullable: true,
          validators: [(c: AbstractControl): ValidationErrors | null => this.check(field, c)],
        }),
      ]),
    ) as Record<SupportField, FormControl<string>>,
  );

  /** The social pages, in the order the form shows them. */
  protected get socials(): readonly SupportField[] {
    return SUPPORT_SOCIAL_FIELDS;
  }

  /** What is saved; the form is "unsaved" while it differs. */
  private readonly baseline = signal<SupportDraft | null>(null);
  private readonly current = signal<SupportDraft | null>(null);
  private readonly submitted = signal(false);
  protected readonly leaveOpen = signal(false);
  private leaveResolve: ((leave: boolean) => void) | null = null;

  /** The preview of what the customer app would show: live, from what is typed. */
  protected readonly preview = computed(() => {
    const d = this.current();
    if (!d) return null;
    const lang = this.language.currentLang();
    const t = (key: string, params?: object): string => this.translate.instant(key, params);
    const set = (f: SupportField): boolean => d[f].trim() !== "";
    // A link is only a link once it passes the same check Save uses.
    const valid = (f: SupportField): boolean => set(f) && validateSupportField(f, d[f]) === null;

    const rows: PreviewRow[] = [];
    if (set("phone")) {
      rows.push({
        id: "phone",
        icon: "pi pi-phone",
        label: t("SUPPORT.CONTACT.PREVIEW.CALL"),
        value: d.phone.trim(),
        href: valid("phone") ? `tel:${d.phone.replace(/[^0-9+]/g, "")}` : null,
        ltr: true,
      });
    }
    if (set("whatsapp")) {
      rows.push({
        id: "whatsapp",
        icon: "pi pi-whatsapp",
        label: t("SUPPORT.CONTACT.WHATSAPP"),
        value: d.whatsapp.trim(),
        href: valid("whatsapp") ? `https://wa.me/${d.whatsapp.replace(/[^0-9]/g, "")}` : null,
        ltr: true,
      });
    }
    if (set("email")) {
      rows.push({
        id: "email",
        icon: "pi pi-envelope",
        label: t("SUPPORT.CONTACT.PREVIEW.EMAIL"),
        value: d.email.trim(),
        href: valid("email") ? `mailto:${d.email.trim()}` : null,
        ltr: true,
      });
    }

    // The customer sees the address in their language: show the one of this page's language.
    const addressField: SupportField = lang === "ar" ? "addressAr" : "addressEn";
    const otherField: SupportField = lang === "ar" ? "addressEn" : "addressAr";
    const address = d[addressField].trim();
    const addressHint =
      set(addressField) !== set(otherField)
        ? t("SUPPORT.CONTACT.PREVIEW.ADDRESS_MISSING", {
            language: t(
              set(addressField)
                ? `SUPPORT.CONTACT.PREVIEW.LANG_${lang === "ar" ? "EN" : "AR"}`
                : `SUPPORT.CONTACT.PREVIEW.LANG_${lang === "ar" ? "AR" : "EN"}`,
            ),
          })
        : "";

    const socials: PreviewSocial[] = SUPPORT_SOCIAL_FIELDS.filter(set).map((id) => ({
      id,
      icon: SOCIAL_ICONS[id],
      label: t(`SUPPORT.CONTACT.SOCIAL_${id.toUpperCase()}`),
      href: valid(id) ? d[id].trim() : null,
    }));

    // What the customer will NOT see: every empty detail, named.
    const hidden: string[] = [];
    if (!set("phone")) hidden.push(t("SUPPORT.CONTACT.PHONE"));
    if (!set("whatsapp")) hidden.push(t("SUPPORT.CONTACT.WHATSAPP"));
    if (!set("email")) hidden.push(t("SUPPORT.CONTACT.EMAIL"));
    if (!set("addressAr") && !set("addressEn")) hidden.push(t("SUPPORT.CONTACT.ADDRESS"));
    if (!set("mapUrl")) hidden.push(t("SUPPORT.CONTACT.MAP_URL"));
    for (const id of SUPPORT_SOCIAL_FIELDS) {
      if (!set(id)) hidden.push(t(`SUPPORT.CONTACT.SOCIAL_${id.toUpperCase()}`));
    }

    return {
      rows,
      address,
      addressHint,
      mapHref: valid("mapUrl") ? d.mapUrl.trim() : null,
      hasMap: set("mapUrl"),
      socials,
      hidden: hidden.join(lang === "ar" ? "، " : ", "),
      empty: !rows.length && !address && !set("mapUrl") && !socials.length,
    };
  });

  /** The bar with Discard and Save: only while there is something to save (or it is being saved). */
  protected readonly showBar = computed(() => this.canEdit() && (this.dirty() || this.saving()));

  protected socialIcon(field: SupportField): string {
    return SOCIAL_ICONS[field as keyof typeof SOCIAL_ICONS] ?? "pi pi-link";
  }

  protected readonly dirty = computed(() => {
    const base = this.baseline();
    const now = this.current();
    return !!base && !!now && isSupportDirty(now, base);
  });

  constructor() {
    this.form.valueChanges.subscribe(() => this.current.set(this.form.getRawValue()));
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.service.load().subscribe((ok) => {
      if (ok) this.adopt();
    });
  }

  /** Put the saved details in the form. */
  private adopt(): void {
    const info = this.service.info();
    if (!info) return;
    const draft = toSupportDraft(info);
    this.form.reset(draft);
    this.baseline.set(draft);
    this.current.set(draft);
    this.submitted.set(false);
    if (this.canEdit()) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
  }

  /** Our own check of one field (the contract's limits); the key of the message, or none. */
  private check(field: SupportField, control: AbstractControl): ValidationErrors | null {
    const key = validateSupportField(field, String(control.value ?? ""));
    return key ? { support: key } : null;
  }

  /** The text to show under a field: our check or the server's — after the field was touched or Save was tried. */
  protected errorKey(field: SupportField): string {
    const control = this.form.controls[field];
    if (!control.errors || !(control.touched || this.submitted())) return "";
    return (control.errors["support"] as string | undefined) ?? "";
  }

  protected serverError(field: SupportField): string {
    const text = this.form.controls[field].errors?.["server"];
    return typeof text === "string" ? text : "";
  }

  protected save(): void {
    if (!this.canEdit() || this.saving()) return;

    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.notify.warning("SUPPORT.FIX_ERRORS");
      return;
    }

    const draft = this.form.getRawValue();
    this.service.save(toSupportPayload(draft)).subscribe(({ ok, errors }) => {
      if (ok) {
        // What was sent, trimmed, is now what is saved.
        const saved = toSupportDraft(this.service.info() ?? toSupportPayload(draft));
        this.form.reset(saved);
        this.baseline.set(saved);
        this.current.set(saved);
        this.submitted.set(false);
        return;
      }
      for (const [serverField, text] of Object.entries(errors)) {
        const field = supportFieldOf(serverField);
        if (field) this.form.controls[field].setErrors({ server: text });
      }
    });
  }

  protected discard(): void {
    if (this.saving()) return;
    this.adopt();
  }

  // ── Leaving with unsaved edits ───────────────────────
  /** Asked by `unsavedChangesGuard` before the route changes. */
  canLeave(): boolean | Promise<boolean> {
    if (!this.dirty()) return true;
    this.leaveOpen.set(true);
    return new Promise<boolean>((resolve) => (this.leaveResolve = resolve));
  }

  protected leave(): void {
    this.settleLeave(true);
  }

  protected stay(): void {
    this.settleLeave(false);
  }

  private settleLeave(leave: boolean): void {
    this.leaveOpen.set(false);
    this.leaveResolve?.(leave);
    this.leaveResolve = null;
  }

  /** Closing or reloading the tab: the browser shows its own "Leave site?" box. */
  @HostListener("window:beforeunload", ["$event"])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }
}
