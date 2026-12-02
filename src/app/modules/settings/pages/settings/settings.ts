import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChildren,
} from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { HasUnsavedChanges } from "@core/guards/unsaved-changes.guard";
import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { ConfirmModalComponent } from "@shared/components/confirm-modal/confirm-modal.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { TabItem, TabsComponent } from "@shared/components/tabs/tabs.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { SETTINGS_SECTIONS, SettingsSectionId } from "../../model/settings-sections";
import { SettingsService } from "../../service/settings.service";
import { SettingsPoliciesService } from "../../service/settings-policies.service";
import { SettingsPoliciesTab } from "../../components/policies-tab/policies-tab";
import { SettingsBookingCard } from "../../components/booking-card/booking-card";
import { SettingsCancellationCard } from "../../components/cancellation-card/cancellation-card";
import { SettingsPointsCard } from "../../components/points-card/points-card";
import { SettingsNotificationsCard } from "../../components/notifications-card/notifications-card";
import { SettingsCancelReasonsCard } from "../../components/cancel-reasons-card/cancel-reasons-card";
import { SettingsCustomersCard } from "../../components/customers-card/customers-card";
import { SettingsPaymentCard } from "../../components/payment-card/payment-card";

/** The two pages of Settings: the cards, and the Terms / Privacy policy editors. */
export type SettingsTab = "settings" | "policies";

/** What the badge next to "Save settings" says. */
export type SaveBadge = "unsaved" | "saved" | "never";

/**
 * Settings (`/main/settings`) — the salon-wide settings (one record for all branches).
 *
 * The shell: header with the save state ("All saved" / "Unsaved changes") and the "Save settings" /
 * "Discard" buttons, two tabs — Settings (a left menu that follows the scroll and jumps to a card,
 * one card per section) and Terms & privacy (four rich-text editors) — and the loading and failed
 * states. Each tab is read and saved on its own (`/settings`, `/settings/policies`); the header
 * shows and saves the tab you are on.
 *
 * Edits are not lost by accident: leaving the page with unsaved changes (on either tab) asks first (route guard +
 * dialog), and closing or reloading the tab gets the browser's own warning. A Save that finds
 * problems scrolls to the first one and focuses it.
 *
 * Without `Setting.Edit` the page is read-only: no Save, no Discard.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-page",
  standalone: true,
  imports: [
    TranslateModule,
    PageHeaderComponent,
    AppButtonComponent,
    StatusBadgeComponent,
    SkeletonComponent,
    FailedStateComponent,
    ConfirmModalComponent,
    TabsComponent,
    SettingsPoliciesTab,
    SettingsBookingCard,
    SettingsCancellationCard,
    SettingsPointsCard,
    SettingsNotificationsCard,
    SettingsCancelReasonsCard,
    SettingsCustomersCard,
    SettingsPaymentCard,
  ],
  templateUrl: "./settings.html",
  styleUrl: "./settings.scss",
})
export class SettingsPage implements OnInit, OnDestroy, HasUnsavedChanges {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly policies = inject(SettingsPoliciesService);

  protected readonly sections = SETTINGS_SECTIONS;
  /** Which page is open. */
  protected readonly tab = signal<SettingsTab>("settings");
  /** Loading state of the cards (the Terms & privacy tab handles its own). */
  protected readonly state = this.service.loadState;
  protected readonly canEdit = this.service.canEdit;

  // The header (badge, Save, Discard) belongs to the tab that is open.
  protected readonly dirty = computed(() =>
    this.tab() === "settings" ? this.service.dirty() : this.policies.dirty(),
  );
  protected readonly saving = computed(() =>
    this.tab() === "settings" ? this.service.saving() : this.policies.saving(),
  );
  /** The open tab has been read, so its state can be shown and saved. */
  protected readonly headerReady = computed(() =>
    this.tab() === "settings"
      ? this.service.loadState() === "ready"
      : this.policies.loadState() === "ready" && !!this.policies.draft(),
  );
  private readonly updatedAt = computed(() =>
    this.tab() === "settings" ? this.service.updatedAt() : this.policies.updatedAt(),
  );

  protected readonly tabs = computed<TabItem[]>(() => {
    this.language.currentLang(); // re-translate when the language changes
    // The tab you are NOT on shows a "•" (and says so to screen readers) while it holds unsaved edits.
    const item = (value: SettingsTab, key: string, dirty: boolean): TabItem => ({
      value,
      label: this.translate.instant(key) + (dirty ? " •" : ""),
      hint: dirty ? this.translate.instant("SETTINGS.TABS.UNSAVED") : undefined,
    });
    const open = this.tab();
    return [
      item("settings", "SETTINGS.TABS.SETTINGS", open !== "settings" && this.service.dirty()),
      item("policies", "SETTINGS.TABS.POLICIES", open !== "policies" && this.policies.dirty()),
    ];
  });

  /** Either tab holds something unsaved (what leaving the page must ask about). */
  private readonly anyDirty = computed(() => this.service.dirty() || this.policies.dirty());

  /** The section the left menu highlights (the one being read, or the one just clicked). */
  protected readonly active = signal<SettingsSectionId>(SETTINGS_SECTIONS[0].id);

  protected readonly badge = computed<SaveBadge>(() => {
    if (this.dirty()) return "unsaved";
    return this.updatedAt() ? "saved" : "never";
  });

  /** "Last saved 26 Nov, 12:15 PM" in salon time — the tooltip of the "All saved" badge. */
  protected readonly savedAtLabel = computed(() => {
    const at = this.updatedAt();
    if (!at) return null;
    const lang = this.language.currentLang();
    const when = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      timeZone: "Africa/Cairo",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(at));
    return this.translate.instant("SETTINGS.LAST_SAVED", { when });
  });

  private readonly sectionEls = viewChildren<ElementRef<HTMLElement>>("sectionEl");
  private observer: IntersectionObserver | null = null;
  private readonly visible = new Set<string>();

  constructor() {
    // The cards exist only once the settings are read: (re)watch them whenever they appear.
    effect(() => this.watch(this.sectionEls().map((r) => r.nativeElement)));
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  protected load(): void {
    this.service.load().subscribe();
  }

  protected onTab(tab: string): void {
    this.tab.set(tab === "policies" ? "policies" : "settings");
  }

  /** Saves the tab that is open. */
  protected save(): void {
    const settings = this.tab() === "settings";
    const owner = settings ? this.service : this.policies;
    owner.save().subscribe((saved) => {
      if (!saved && owner.hasErrors()) this.focusFirstProblem();
    });
  }

  protected discard(): void {
    (this.tab() === "settings" ? this.service : this.policies).discard();
  }

  // ----- leaving with unsaved changes -----

  /** The "Leave without saving?" dialog is open. */
  protected readonly leaveOpen = signal(false);
  private answerLeave: ((leave: boolean) => void) | null = null;

  /** Asked by `unsavedChangesGuard` before the route changes. */
  canLeave(): boolean | Promise<boolean> {
    if (!this.anyDirty()) return true;
    return new Promise<boolean>((resolve) => {
      this.answerLeave = resolve;
      this.leaveOpen.set(true);
    });
  }

  protected leave(): void {
    this.settleLeave(true);
  }

  protected stay(): void {
    this.settleLeave(false);
  }

  private settleLeave(leave: boolean): void {
    this.leaveOpen.set(false);
    this.answerLeave?.(leave);
    this.answerLeave = null;
  }

  /** Closing or reloading the tab: the browser shows its own "Leave site?" box (it picks the words). */
  @HostListener("window:beforeunload", ["$event"])
  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.anyDirty()) return;
    event.preventDefault();
    event.returnValue = "";
  }

  // ----- after a Save that found problems -----

  /** Scrolls to the first thing under a field that needs attention (page order) and focuses it. */
  private focusFirstProblem(): void {
    afterNextRender(
      () => {
        const target = this.host.nativeElement.querySelector<HTMLElement>(
          ".fli--error input, .rte--error .ql-editor, .chip--problem .chip__name, .problem, .note--error",
        );
        if (!target) return;
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "center" });
        if (target.matches("input, button, [contenteditable]"))
          target.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Left menu: scroll to the card and highlight it right away (the scroll spy takes over after). */
  protected goTo(id: SettingsSectionId): void {
    this.active.set(id);
    const el = this.sectionEls().find((r) => r.nativeElement.id === id)?.nativeElement;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  /** Scroll spy: the first card (in page order) that is in the upper part of the view is the active one. */
  private watch(els: HTMLElement[]): void {
    this.observer?.disconnect();
    this.visible.clear();
    if (!els.length || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) this.visible.add(e.target.id);
          else this.visible.delete(e.target.id);
        }
        const first = SETTINGS_SECTIONS.find((s) => this.visible.has(s.id));
        if (first) this.active.set(first.id);
      },
      // a card counts once it reaches the top 40% of the scroll area
      { rootMargin: "0px 0px -60% 0px" },
    );
    this.observer = observer;
    els.forEach((el) => observer.observe(el));
  }
}
