import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { PaginationComponent } from "@shared/components/pagination/pagination.component";
import { SearchInputComponent } from "@shared/components/search-input/search-input.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { TabItem, TabsComponent } from "@shared/components/tabs/tabs.component";
import { TABLE_PAGE_SIZE } from "@shared/model/pagination.constants";
import { AuthService } from "../../../auth/service/auth.service";
import { SupportMessage, SupportMessageStatus } from "../../model/support.model";
import { SupportMessagesService } from "../../service/support-messages.service";
import { SUPPORT_TABS, SupportTabKey } from "../../utils/support-tabs.util";

const TAB_PANEL = "support-panel";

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

/**
 * Support messages (`/main/support/messages`) — what customers wrote from the app's Help & support.
 *
 * An inbox of cards, newest first: who wrote (with phone and email to answer them), when, and the
 * message itself. New messages have an accent edge; the tabs (All / New / Handled) show their
 * counts, which follow the search. Staff mark a message handled once answered, or delete it
 * (after confirming); both also work on a selection of the page.
 */
@Component({
  selector: "app-support-messages",
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    PageHeaderComponent,
    TabsComponent,
    SearchInputComponent,
    AppButtonComponent,
    AvatarComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
    FailedStateComponent,
    SkeletonComponent,
    PaginationComponent,
    ConfirmModalComponent,
  ],
  templateUrl: "./support-messages.html",
  styleUrl: "./support-messages.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupportMessages implements OnInit {
  private readonly support = inject(SupportMessagesService);
  private readonly auth = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly meta = this.support.meta;
  protected readonly loading = this.support.loading;
  protected readonly saving = this.support.saving;
  protected readonly hasError = this.support.hasError;
  protected readonly search = this.support.search;
  protected readonly tab = this.support.tab;
  protected readonly panelId = TAB_PANEL;
  protected readonly pageSize = TABLE_PAGE_SIZE;

  protected readonly canEdit = computed(() =>
    this.auth.hasPermission(PERMISSIONS.SupportMessage.Edit),
  );
  protected readonly canDelete = computed(() =>
    this.auth.hasPermission(PERMISSIONS.SupportMessage.Delete),
  );
  private readonly canViewCustomers = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Customer.View),
  );

  // ── Tabs ─────────────────────────────────────────────
  protected readonly tabs = computed<TabItem[]>(() => {
    this.language.currentLang();
    const { newCount, handledCount } = this.support.summary();
    // Zeros are never shown before the first response (the meta is still null).
    const known = this.meta() !== null;
    const counts: Record<SupportTabKey, number> = {
      all: newCount + handledCount,
      new: newCount,
      handled: handledCount,
    };
    return SUPPORT_TABS.map((value) => ({
      value,
      label: this.translate.instant(`SUPPORT.TABS.${value.toUpperCase()}`),
      count: known ? counts[value] : null,
    }));
  });

  // ── Cards ────────────────────────────────────────────
  protected readonly cards = computed<SupportCard[]>(() => {
    const lang = this.language.currentLang();
    return this.support.messages().map((m) => this.toCard(m, lang));
  });

  // ── Selection ────────────────────────────────────────
  protected readonly selection = signal<number[]>([]);
  protected readonly allSelected = computed(
    () => this.cards().length > 0 && this.cards().every((c) => this.selection().includes(c.id)),
  );
  protected readonly selectable = computed(() => this.canEdit() || this.canDelete());

  // ── Delete dialog ────────────────────────────────────
  /** The ids waiting for a confirmation; empty = closed. */
  protected readonly deleteTargets = signal<number[]>([]);
  protected readonly deleteTitle = computed(() =>
    this.translate.instant(
      this.deleteTargets().length > 1 ? "SUPPORT.DELETE.TITLE_MANY" : "SUPPORT.DELETE.TITLE_ONE",
    ),
  );
  protected readonly deleteMessage = computed(() =>
    this.translate.instant(
      this.deleteTargets().length > 1
        ? "SUPPORT.DELETE.MESSAGE_MANY"
        : "SUPPORT.DELETE.MESSAGE_ONE",
      { count: this.deleteTargets().length },
    ),
  );

  ngOnInit(): void {
    // Always start on "All" with no search, even if the (root-provided) service remembers an earlier visit.
    this.selection.set([]);
    this.support.initialize();
  }

  // ── Tabs / search / paging ───────────────────────────
  protected onTab(value: string): void {
    if (!SUPPORT_TABS.includes(value as SupportTabKey)) return;
    this.selection.set([]);
    this.support.setTab(value as SupportTabKey);
  }

  protected onSearch(term: string): void {
    // Ignore emissions that change nothing (e.g. typing then deleting a trailing space).
    if ((term.trim() || undefined) === this.search()) return;
    this.selection.set([]);
    this.support.setSearch(term);
  }

  protected onPage(page: number): void {
    this.selection.set([]);
    this.support.setPage(page);
  }

  protected reload(): void {
    this.support.load();
  }

  // ── Selection ────────────────────────────────────────
  protected isSelected(id: number): boolean {
    return this.selection().includes(id);
  }

  protected toggleSelected(id: number): void {
    this.selection.update((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]));
  }

  protected toggleAll(): void {
    this.selection.set(this.allSelected() ? [] : this.cards().map((c) => c.id));
  }

  // ── Mark handled / delete ────────────────────────────
  protected markHandled(ids: number[]): void {
    if (!this.canEdit() || this.saving() || !ids.length) return;
    this.support.markHandled(ids).subscribe((ok) => {
      if (ok) this.selection.update((sel) => sel.filter((id) => !ids.includes(id)));
    });
  }

  protected askDelete(ids: number[]): void {
    if (this.canDelete() && ids.length) this.deleteTargets.set(ids);
  }

  protected confirmDelete(): void {
    if (!this.canDelete() || this.saving()) return;
    const ids = this.deleteTargets();
    this.support.delete(ids).subscribe((ok) => {
      if (!ok) return;
      this.deleteTargets.set([]);
      this.selection.update((sel) => sel.filter((id) => !ids.includes(id)));
    });
  }

  // ── Template helpers ─────────────────────────────────
  protected customerLink(card: SupportCard): string[] | null {
    return this.canViewCustomers() ? ["/main/customers", String(card.customerId)] : null;
  }

  // ── Mapping ──────────────────────────────────────────
  private toCard(m: SupportMessage, lang: string): SupportCard {
    const locale = lang === "ar" ? "ar-EG" : "en-US";
    const date = (iso: string): string =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Cairo",
      }).format(new Date(iso));
    const phone = m.phoneNumber.trim();
    const email = m.email.trim();
    const handled = m.status === SupportMessageStatus.Handled;

    return {
      id: m.id,
      customerId: m.customerId,
      customerName: m.customerName,
      message: m.message,
      isNew: !handled,
      date: date(m.createdAt),
      phone,
      phoneHref: phone ? `tel:${phone.replace(/[^0-9+]/g, "")}` : null,
      email,
      emailHref: email ? `mailto:${email}` : null,
      handledText:
        handled && m.handledAt
          ? this.translate.instant("SUPPORT.HANDLED_BY", {
              name: m.handledByName ?? "—",
              date: date(m.handledAt),
            })
          : null,
    };
  }
}
