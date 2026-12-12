import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, catchError, finalize, map, of, tap } from "rxjs";

import { PERMISSIONS } from "@core/auth/permissions";
import { NotificationService } from "@core/services/notification.service";
import { ApiErrors } from "@shared/model/api_response.model";
import { AuthService } from "../../auth/service/auth.service";
import { SupportInfo } from "../model/support.model";
import { SUPPORT_REPOSITORY } from "../repository/support.repository";

export type SupportLoadState = "loading" | "ready" | "failed";

/**
 * SupportInfoService — the contact details the customer app shows (`/settings/support`): read once
 * when the page opens, saved as a whole. The page owns the form; this holds what is saved, the
 * load state and the Save request. A 400 comes back as `{ serverField: text }` for the page to put on
 * the fields.
 */
@Injectable({ providedIn: "root" })
export class SupportInfoService {
  private readonly repository = inject(SUPPORT_REPOSITORY);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);

  private readonly _info = signal<SupportInfo | null>(null);
  private readonly _loadState = signal<SupportLoadState>("loading");
  private readonly _saving = signal(false);

  /** What is saved on the server. */
  readonly info = this._info.asReadonly();
  readonly loadState = this._loadState.asReadonly();
  readonly saving = this._saving.asReadonly();
  readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.Setting.Edit));

  /** Reads the saved details → `true` when it worked. */
  load(): Observable<boolean> {
    this._loadState.set("loading");
    return this.repository.getInfo().pipe(
      map((res) => {
        if (!res.status || !res.data) return this.fail();
        this._info.set(res.data);
        this._loadState.set("ready");
        return true;
      }),
      catchError(() => of(this.fail())),
    );
  }

  /**
   * Saves the whole form → `{ ok: true }`, or `{ ok: false, errors }` with the server's field
   * errors (empty when it failed some other way — the error interceptor already said why).
   */
  save(payload: SupportInfo): Observable<{ ok: boolean; errors: Record<string, string> }> {
    this._saving.set(true);
    return this.repository.updateInfo(payload).pipe(
      map((res) => ({ ok: !!res.status, errors: res.status ? {} : textsOf(res.errors) })),
      tap((result) => {
        if (!result.ok) return;
        this._info.set(payload);
        this.notify.success("SUPPORT.INFO_SAVED");
      }),
      catchError((err: { status?: number; error?: { errors?: ApiErrors } }) =>
        of({ ok: false, errors: err?.status === 400 ? textsOf(err.error?.errors) : {} }),
      ),
      finalize(() => this._saving.set(false)),
    );
  }

  private fail(): false {
    this._loadState.set("failed");
    return false;
  }
}

/** `{ "Social.Instagram": "Must be a valid http(s) URL" }` → text per field (an array keeps its first text). */
function textsOf(errors: ApiErrors | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, value] of Object.entries(errors ?? {})) {
    const text = Array.isArray(value) ? value[0] : value;
    if (typeof text === "string" && text) out[field] = text;
  }
  return out;
}
