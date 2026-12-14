import { Injectable, computed, inject, signal } from "@angular/core";
import { Observable, Subscription, catchError, finalize, map, of, tap } from "rxjs";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import { TABLE_PAGE_SIZE } from "@shared/model/pagination.constants";
import { SupportMessage } from "../model/support.model";
import { SUPPORT_REPOSITORY } from "../repository/support.repository";
import { readSupportSummary, supportTabStatus } from "../utils/support-tabs.util";
import { SupportTabKey } from "../model/support-view.model";

/**
 * SupportMessagesService — state of the Support messages inbox: the tab (All / New / Handled, with
 * the counts of every tab), the search, the messages of the current page (server-side filtering
 * and paging) and the mark-handled / delete mutations.
 *
 * The tab counts come from `meta.additionalData` and follow the search but not the tab, so
 * switching tabs never changes the other tabs' numbers. Mutations resolve to a plain `true` /
 * `false`; the service toasts a localized success message, failures were already explained by the
 * error interceptor.
 */
@Injectable({ providedIn: "root" })
export class SupportMessagesService {
  private readonly repository = inject(SUPPORT_REPOSITORY);
  private readonly notify = inject(NotificationService);

  private readonly _messages = signal<SupportMessage[]>([]);
  private readonly _meta = signal<PaginationMeta | null>(null);
  private readonly _tab = signal<SupportTabKey>("all");
  private readonly _search = signal<string | undefined>(undefined);
  private readonly _page = signal(1);
  private readonly _loading = signal(false);
  private readonly _hasError = signal(false);
  private readonly pendingMutations = signal(0);

  /** Newest request wins; the id stops an obsolete request's `finalize` clearing `loading`. */
  private inFlight?: Subscription;
  private requestId = 0;

  readonly messages = this._messages.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly tab = this._tab.asReadonly();
  readonly search = this._search.asReadonly();
  readonly page = this._page.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly hasError = this._hasError.asReadonly();
  readonly saving = computed(() => this.pendingMutations() > 0);
  readonly summary = computed(() => readSupportSummary(this._meta()));

  /** Open the inbox on "All", page 1, with no search — and load it. */
  initialize(): void {
    this._tab.set("all");
    this._search.set(undefined);
    this._page.set(1);
    this._messages.set([]);
    this._meta.set(null);
    this.load();
  }

  /** A failure sets `hasError` but keeps the previous messages; only the latest response writes. */
  load(): void {
    const currentRequest = ++this.requestId;

    this.inFlight?.unsubscribe();
    this._loading.set(true);
    this._hasError.set(false);
    this.inFlight = this.repository
      .getMessages({
        status: supportTabStatus(this._tab()),
        search: this._search(),
        pageNumber: this._page(),
        pageSize: TABLE_PAGE_SIZE,
      })
      .pipe(
        catchError(() => {
          this._hasError.set(true);
          return of(null);
        }),
        finalize(() => {
          if (currentRequest === this.requestId) this._loading.set(false);
        }),
      )
      .subscribe((res) => {
        if (!res) return;
        this._messages.set(res.data ?? []);
        this._meta.set(res.meta);
      });
  }

  setTab(tab: SupportTabKey): void {
    if (tab === this._tab()) return;
    this._tab.set(tab);
    this._page.set(1);
    this.load();
  }

  /** Apply a search (empty clears it) and reload from page 1. */
  setSearch(search: string | undefined): void {
    this._search.set(search?.trim() || undefined);
    this._page.set(1);
    this.load();
  }

  setPage(pageNumber: number): void {
    this._page.set(pageNumber);
    this.load();
  }

  /** Mark messages as handled (all-or-nothing) → `true` on success; reloads the list. */
  markHandled(ids: number[]): Observable<boolean> {
    return this.mutate(this.repository.markHandled({ ids }), "SUPPORT.HANDLED").pipe(
      tap((ok) => ok && this.load()),
    );
  }

  /**
   * Delete messages (all-or-nothing) → `true` on success; reloads the list, one page back when the
   * deleted messages were all that page held.
   */
  delete(ids: number[]): Observable<boolean> {
    return this.mutate(this.repository.deleteMessages({ ids }), "SUPPORT.DELETED").pipe(
      tap((ok) => {
        if (!ok) return;
        if (this._page() > 1 && ids.length >= this._messages().length)
          this._page.update((p) => p - 1);
        this.load();
      }),
    );
  }

  private mutate(request: Observable<ApiResponse<null>>, successKey: string): Observable<boolean> {
    this.pendingMutations.update((n) => n + 1);

    return request.pipe(
      map((res) => {
        if (!res.status) throw new Error(res.message);
        return true;
      }),
      tap(() => this.notify.success(successKey)),
      catchError(() => of(false)),
      finalize(() => this.pendingMutations.update((n) => n - 1)),
    );
  }
}
