import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, catchError, finalize, map, of, switchMap, tap } from "rxjs";

import { PERMISSIONS } from "@core/auth/permissions";
import { NotificationService } from "@core/services/notification.service";
import { ApiErrors } from "@shared/model/api_response.model";
import { AuthService } from "../../auth/service/auth.service";
import { SettingsPolicies } from "../model/settings.model";
import { SETTINGS_REPOSITORY } from "../repository/settings.repository";
import {
  PoliciesDraft,
  PolicyField,
  isPoliciesDirty,
  toPoliciesDraft,
  toPoliciesPayload,
  validatePolicies,
} from "../utils/settings-policies.util";
import { SettingsFormError, SettingsLoadState } from "./settings.service";

/**
 * The Terms / Privacy policy tab of the Settings page: four rich-text documents (Terms and Privacy
 * policy, each in English and Arabic), read and saved on their own (`/settings/policies`).
 *
 * Works like {@link SettingsService}: the page edits `draft()`, `dirty()` is the difference from what
 * is saved, problems are keyed by field (ours show after the first Save attempt, the server's 400
 * until the field is edited). One difference: the server cleans the HTML on save (scripts, event
 * attributes and `javascript:` links go), so after a save the page shows the value read back —
 * `readVersion()` moves each time the draft is replaced from the server, so editors know to redraw.
 */
@Injectable({ providedIn: "root" })
export class SettingsPoliciesService {
  private readonly repository = inject(SETTINGS_REPOSITORY);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);

  private readonly saved = signal<SettingsPolicies | null>(null);
  private readonly serverErrors = signal<Record<string, string>>({});
  private readonly attempted = signal(false);
  private readonly pendingSaves = signal(0);
  private readonly version = signal(0);

  /** "loading" until the first read — the tab reads on first open, not with the page. */
  readonly loadState = signal<SettingsLoadState>("loading");
  readonly draft = signal<PoliciesDraft | null>(null);

  readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.Setting.Edit));
  readonly saving = computed(() => this.pendingSaves() > 0);
  /** UTC ISO of the last save of any setting; null if never saved. */
  readonly updatedAt = computed(() => this.saved()?.updatedAt ?? null);
  /** Moves whenever the draft is replaced from the server (a read, a Discard) — not while typing. */
  readonly readVersion = this.version.asReadonly();

  readonly dirty = computed(() => {
    const saved = this.saved();
    const draft = this.draft();
    return !!saved && !!draft && isPoliciesDirty(draft, toPoliciesDraft(saved));
  });

  readonly errors = computed<Record<string, SettingsFormError>>(() => {
    const draft = this.draft();
    const own = draft && this.attempted() ? validatePolicies(draft) : {};
    const fromServer: Record<string, SettingsFormError> = {};
    for (const [field, text] of Object.entries(this.serverErrors())) fromServer[field] = { text };
    return { ...fromServer, ...own };
  });

  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  /** Reads the policies and resets the draft to them. `true` when it worked. */
  load(): Observable<boolean> {
    this.loadState.set("loading");
    return this.repository.getPolicies().pipe(
      map((res) => {
        if (!res.status || !res.data) return this.failLoad();
        this.adopt(res.data);
        return true;
      }),
      catchError(() => of(this.failLoad())),
    );
  }

  /** Changes one document of the draft; a server error on it clears. */
  update(field: PolicyField, html: string): void {
    const draft = this.draft();
    if (!draft || draft[field] === html) return;
    this.draft.set({ ...draft, [field]: html });
    if (this.serverErrors()[field] !== undefined) {
      const { [field]: _gone, ...rest } = this.serverErrors();
      this.serverErrors.set(rest);
    }
  }

  /** Throws the edits away: every document goes back to what is saved. */
  discard(): void {
    const saved = this.saved();
    if (!saved) return;
    this.draft.set(toPoliciesDraft(saved));
    this.serverErrors.set({});
    this.attempted.set(false);
    this.version.update((v) => v + 1);
  }

  /**
   * "Save settings" on this tab. `true` once saved and read back; `false` when something is wrong
   * (our check — nothing is sent — or the server's 400, shown by field in `errors()`).
   */
  save(): Observable<boolean> {
    const draft = this.draft();
    if (!draft || this.saving()) return of(false);

    this.attempted.set(true);
    if (Object.keys(validatePolicies(draft)).length) {
      this.notify.warning("SETTINGS.FIX_ERRORS");
      return of(false);
    }

    this.serverErrors.set({});
    this.pendingSaves.update((n) => n + 1);
    return this.repository.updatePolicies(toPoliciesPayload(draft)).pipe(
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

  /** The server cleaned what was sent: show what it kept. If the read fails the save still worked. */
  private reread(): Observable<boolean> {
    return this.repository.getPolicies().pipe(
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

  private adopt(data: SettingsPolicies): void {
    this.saved.set(data);
    this.draft.set(toPoliciesDraft(data));
    this.serverErrors.set({});
    this.attempted.set(false);
    this.version.update((v) => v + 1);
    this.loadState.set("ready");
  }

  private failLoad(): false {
    this.loadState.set("failed");
    return false;
  }
}

function textsOf(errors: ApiErrors | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, value] of Object.entries(errors ?? {})) {
    out[field] = Array.isArray(value) ? value[0] : value;
  }
  return out;
}
