import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  signal,
} from "@angular/core";
import { NavigationEnd, Router } from "@angular/router";
import { toSignal } from "@angular/core/rxjs-interop";
import { filter } from "rxjs";
import { TranslateModule } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { AuthService } from "../../../../modules/auth/service/auth.service";
import { OverviewCountersService } from "../../../../modules/dashboard/service/overview-counters.service";
import { LanguageService } from "@core/services/language.service";
import { BRAND } from "@core/brand/brand";
import { NAV_SECTIONS, NavItem, NavSection } from "../../nav.config";
import { SidebarService } from "./sidebar.service";

// Kept in sync with $bp-lg in the layout SCSS — below this width the sidebar is an
// off-canvas overlay and always renders expanded.
const MOBILE_BREAKPOINT = 900;

/**
 * Sidebar — primary navigation, driven by nav.config.ts.
 * - Sections group related pages; the Settings item expands into sub-pages.
 * - Items the user lacks the permission for are hidden (route guards remain the boundary).
 * - Desktop can collapse to an icon rail; below 900px it is an off-canvas drawer.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-sidebar",
  standalone: true,
  imports: [TranslateModule],
  templateUrl: "./sidebar.html",
  styleUrl: "./sidebar.scss",
})
export class Sidebar {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly sidebar = inject(SidebarService);
  protected readonly lang = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly counters = inject(OverviewCountersService);
  protected readonly brand = BRAND;

  protected readonly isMobile = signal(
    typeof window !== "undefined" && window.innerWidth <= MOBILE_BREAKPOINT,
  );

  @HostListener("window:resize")
  protected onResize(): void {
    this.isMobile.set(window.innerWidth <= MOBILE_BREAKPOINT);
  }

  protected readonly isCollapsedView = computed(() => this.sidebar.collapsed() && !this.isMobile());

  private isVisible(item: NavItem): boolean {
    if (item.children) return item.children.some((c) => this.isVisible(c));
    return !item.permission || this.auth.hasPermission(item.permission);
  }

  /** Sections with only the items (and sub-items) this user may open; empty sections drop out. */
  protected readonly sections = computed<NavSection[]>(() =>
    NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items
        .filter((item) => this.isVisible(item))
        .map((item) =>
          item.children
            ? { ...item, children: item.children.filter((c) => this.isVisible(c)) }
            : item,
        ),
    })).filter((section) => section.items.length > 0),
  );

  protected readonly topSections = computed(() => this.sections().filter((s) => !s.pinnedBottom));
  protected readonly bottomSections = computed(() => this.sections().filter((s) => s.pinnedBottom));

  private readonly flatItems = NAV_SECTIONS.flatMap((s) =>
    s.items.flatMap((i) => (i.children ? i.children : [i])),
  );

  // Active item derives from the router URL (not clicks) so deep links, refresh,
  // breadcrumbs and back/forward all highlight correctly.
  private readonly navEnd = toSignal(
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)),
    { initialValue: undefined },
  );

  protected readonly activeItemId = computed<string>(() => {
    this.navEnd();
    const url = this.router.url.split("#")[0];
    let best: NavItem | undefined;
    for (const item of this.flatItems) {
      if (!item.route) continue;
      const match =
        url === item.route || url.startsWith(`${item.route}/`) || url.startsWith(`${item.route}?`);
      if (match && (!best || item.route.length > (best.route?.length ?? 0))) best = item;
    }
    return best?.id ?? "";
  });

  protected readonly expandedGroups = signal<Record<string, boolean>>({});
  /** Whole top sections (Salon, Bookings…) collapse too; a section not listed here is expanded. */
  protected readonly expandedSections = signal<Record<string, boolean>>({});

  constructor() {
    // Keep each list's gold marker on its active item. Re-measured after render whenever something that
    // can move or restyle an item changes (route, rail collapse, group expand, permissions, language).
    afterRenderEffect(() => {
      this.activeItemId();
      this.isCollapsedView();
      this.expandedGroups();
      this.expandedSections();
      this.sections();
      this.lang.currentLang();
      this.placeMarkers();
    });

    // The badges come from their own small endpoint, which needs Overview.View.
    if (this.auth.hasPermission(PERMISSIONS.Overview.View)) this.counters.start();

    // Auto-expand a group when the route lands on one of its children.
    effect(() => {
      const active = this.activeItemId();
      for (const item of this.flatItems) {
        if (item.id !== active) continue;
        const parent = NAV_SECTIONS.flatMap((s) => s.items).find((i) =>
          i.children?.some((c) => c.id === active),
        );
        if (parent) this.expandedGroups.update((g) => ({ ...g, [parent.id]: true }));
      }
    });

    // Auto-expand the section the active route belongs to, so navigating in (a link, a
    // breadcrumb, a refresh) never leaves the current page's own nav item hidden.
    effect(() => {
      const active = this.activeItemId();
      const section = NAV_SECTIONS.find((s) => s.items.some((i) => i.id === active));
      if (section) this.expandedSections.update((g) => ({ ...g, [section.id]: true }));
    });
  }

  /**
   * The badge text of a nav item: nothing while the number is unknown or zero (an empty badge is
   * noise), "99+" for big numbers so the badge never grows.
   */
  protected badge(item: NavItem): string | null {
    const value = item.counter ? this.counters.counters()?.[item.counter] : null;
    if (!value || value < 0) return null;
    // The language's digits, like every other number on the dashboard ("٤٢" in Arabic).
    const digits = new Intl.NumberFormat(this.lang.currentLang() === "ar" ? "ar-EG" : "en-US");
    return value > 99 ? `${digits.format(99)}+` : digits.format(value);
  }

  protected isGroupActive(item: NavItem): boolean {
    return !!item.children?.some((c) => c.id === this.activeItemId());
  }

  protected isExpanded(item: NavItem): boolean {
    return !!this.expandedGroups()[item.id];
  }

  protected toggleGroup(item: NavItem): void {
    this.expandedGroups.update((g) => ({ ...g, [item.id]: !g[item.id] }));
  }

  /** A section with no explicit state yet starts expanded. */
  protected isSectionExpanded(section: NavSection): boolean {
    return this.expandedSections()[section.id] !== false;
  }

  protected toggleSection(section: NavSection): void {
    this.expandedSections.update((g) => ({ ...g, [section.id]: !this.isSectionExpanded(section) }));
  }

  protected go(item: NavItem): void {
    if (!item.route) return;
    this.router.navigateByUrl(item.route);
    this.sidebar.closeMobile();
  }

  /** Positions every `.sb__ind` marker on the `.sb__item--active` inside its own list. */
  private placeMarkers(): void {
    const markers = this.host.nativeElement.querySelectorAll<HTMLElement>(".sb__ind");
    markers.forEach((marker) => {
      const active = marker.parentElement?.querySelector<HTMLElement>(".sb__item--active");
      if (!active) {
        marker.classList.remove("sb__ind--on");
        return;
      }
      // 9px inset top and bottom, as the old per-item bar had.
      marker.style.setProperty("--ind-y", `${active.offsetTop + 9}px`);
      marker.style.setProperty("--ind-h", `${Math.max(0, active.offsetHeight - 18)}px`);
      marker.classList.add("sb__ind--on");
      if (
        !marker.classList.contains("sb__ind--ready") &&
        typeof requestAnimationFrame === "function"
      ) {
        requestAnimationFrame(() => marker.classList.add("sb__ind--ready"));
      }
    });
  }
}
