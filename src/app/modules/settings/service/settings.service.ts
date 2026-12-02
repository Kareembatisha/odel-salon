import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, catchError, finalize, map, of, switchMap, tap } from "rxjs";

import { PERMISSIONS } from "@core/auth/permissions";
import { NotificationService } from "@core/services/notification.service";
import { ApiErrors } from "@shared/model/api_response.model";
import { AuthService } from "../../auth/service/auth.service";
import { SettingsData, SettingsDraft } from "../model/settings.model";
import { SETTINGS_REPOSITORY } from "../repository/settings.repository";
import { isDirty, toDraft, toUpdatePayload } from "../utils/settings-payload.util";
import { FieldError, validateSettings } from "../utils/settings-validation.util";

/** Where the page is: first read in flight, ready to edit, or the read failed (retry). */
export type SettingsLoadState = "loading" | "ready" | "failed";

/**
 * A problem to show under a field: one of ours (a key under `SETTINGS.ERRORS` + params, translated
 * by the page) or the server's own text (English only — shown as it came).
 */
export type SettingsFormError = FieldError | { text: string };

/**
 * The Settings page (`/main/settings`): reading the salon-wide settings, editing a draft of them and
 * saving the whole page in one call ("Save settings").
 *
 * - The page edits `draft()`; `saved` is what the server holds. `dirty()` is the difference — it
 *   drives "Save settings" and the leave warning.
 * - Problems are keyed by field name (`minimumNoticeMinutes`, `walletsEnabled`,
 *   `cancelReasons[0].nameAr`) whether they come from our own check or from the server's 400, so
 *   the page puts both under the same field. Our check stays quiet until the first "Save" attempt,
 *   then stays live; a server error clears when its field is edited.
 * - Saving re-reads the settings: the server gives new cancel reasons their ids and stamps
 *   `updatedAt` (the "All saved" badge).
 */
@Injectable({ providedIn: "root" })
export class SettingsService {
  private readonly repository = inject(SETTINGS_REPOSITORY);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);

  private readonly saved = signal<SettingsData | null>(null);
  private readonly serverErrors = signal<Record<string, string>>({});
  /** Set by the first "Save" attempt: from then on our own problems show live. */
  private readonly attempted = signal(false);
  private readonly pendingSaves = signal(0);

  readonly loadState = signal<SettingsLoadState>("loading");
  /** What the page edits; null until the first read. */
  readonly draft = signal<SettingsDraft | null>(null);

  /** Without `Setting.Edit` the page is read-only. */
  readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.Setting.Edit));
  readonly saving = computed(() => this.pendingSaves() > 0);
  /** The read-only floor of "Minimum notice" (customers can cancel until this long before). */
  readonly cancellationCutoffMinutes = computed(() => this.saved()?.cancellationCutoffMinutes ?? 0);
  /** UTC ISO of the last save (the "All saved" badge); null if never saved. */
  readonly updatedAt = computed(() => this.saved()?.updatedAt ?? null);

  /** The page holds something that isn't saved. */
  readonly dirty = computed(() => {
    const saved = this.saved();
    const draft = this.draft();
    return !!saved && !!draft && isDirty(draft, toDraft(saved));
  });

  readonly errors = computed<Record<string, SettingsFormError>>(() => {
    const draft = this.draft();
    const own =
      draft && this.attempted() ? validateSettings(draft, this.cancellationCutoffMinutes()) : {};
    const fromServer: Record<string, SettingsFormError> = {};
    for (const [field, text] of Object.entries(this.serverErrors())) fromServer[field] = { text };
    return { ...fromServer, ...own };
  });

  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  /** Reads the settings and resets the draft to them. `true` when it worked. */
  load(): Observable<boolean> {
    this.loadState.set("loading");
    return this.repository.getSettings().pipe(
      map((res) => {
        if (!res.status || !res.data) return this.failLoad();
        this.adopt(res.data);
        return true;
      }),
      catchError(() => of(this.failLoad())),
    );
  }

  /** Changes fields of the draft; a server error on a field clears once the field is edited. */
  update(patch: Partial<SettingsDraft>): void {
    const draft = this.draft();
    if (!draft) return;
    this.draft.set({ ...draft, ...patch });
    this.clearServerErrors(Object.keys(patch));
  }

  /** Throws the edits away: the draft goes back to what is saved. */
  discard(): void {
    const saved = this.saved();
    if (!saved) return;
    this.draft.set(toDraft(saved));
    this.serverErrors.set({});
    this.attempted.set(false);
  }

  /**
   * "Save settings": sends the whole page in one call. `true` once it is saved (and re-read);
   * `false` when something is wrong — our own check (nothing is sent) or the server's 400, both
   * shown by field in `errors()`. Other failures were already explained by the error interceptor.
   */
  save(): Observable<boolean> {
    const draft = this.draft();
    if (!draft || this.saving()) return of(false);

    this.attempted.set(true);
    if (Object.keys(validateSettings(draft, this.cancellationCutoffMinutes())).length) {
      this.notify.warning("SETTINGS.FIX_ERRORS");
      return of(false);
    }

    this.serverErrors.set({});
    this.pendingSaves.update((n) => n + 1);
    return this.repository.updateSettings(toUpdatePayload(draft)).pipe(
      switchMap((res) => {
        if (!res.status) {
          this.serverErrors.set(textsOf(res.errors));
          return of(false);
        }
        this.notify.success("SETTINGS.SAVED");
        return this.reread();
      }),
      catchError((err: { status?: number; error?: { errors?: ApiErrors } }) => {
        if (err?.status === 400) this.serverErrors.set(textsOf(err.error?.errors));
        return of(false);
      }),
      finalize(() => this.pendingSaves.update((n) => Math.max(0, n - 1))),
    );
  }

  /** Re-reads after a save. If that fails the save still worked: the page asks to be reloaded. */
  private reread(): Observable<boolean> {
    return this.repository.getSettings().pipe(
      tap((res) => {
        if (res.status && res.data) this.adopt(res.data);
        else this.loadState.set("failed");
      }),
      map(() => true),
      catchError(() => {
        this.loadState.set("failed");
        return of(true);
      }),
    );
  }

  private adopt(data: SettingsData): void {
    this.saved.set(data);
    this.draft.set(toDraft(data));
    this.serverErrors.set({});
    this.attempted.set(false);
    this.loadState.set("ready");
  }

  private failLoad(): false {
    this.loadState.set("failed");
    return false;
  }

  private clearServerErrors(patched: string[]): void {
    const current = this.serverErrors();
    if (!Object.keys(current).length) return;

    const touched = new Set(patched);
    // Turning one payment method on also fixes "at least one must stay enabled" (reported on wallets).
    if (touched.has("instaPayEnabled")) touched.add("walletsEnabled");

    const next = Object.fromEntries(
      Object.entries(current).filter(
        ([field]) => ![...touched].some((t) => field === t || field.startsWith(`${t}[`)),
      ),
    );
    if (Object.keys(next).length !== Object.keys(current).length) this.serverErrors.set(next);
  }
}

/** The server's errors as one text per field (a framework may send a list of messages). */
function textsOf(errors: ApiErrors | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, value] of Object.entries(errors ?? {})) {
    out[field] = Array.isArray(value) ? value[0] : value;
  }
  return out;
}
