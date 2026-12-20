import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";

import { AppButtonComponent } from "../app-button/app-button.component";

/** One entry of the menu. */
export interface ActionMenuItem {
  id: string;
  label: string;
  /** PrimeIcons class, e.g. "pi pi-user-edit". */
  icon?: string;
  /** A destructive entry (Cancel booking): red. */
  danger?: boolean;
  disabled?: boolean;
  /** A divider above this entry — keeps the destructive one apart from the rest. */
  separatorBefore?: boolean;
}

/**
 * ActionMenu — a "More actions" dropdown: a trigger button and a panel of entries.
 *
 *   <app-action-menu label="More actions" [items]="items" (selected)="run($event)" />
 *
 * Keyboard (the WAI-ARIA menu button pattern): Enter / Space / Arrow Down open it on the first entry,
 * Arrow Up / Down move (wrapping), Home / End jump, Escape closes and gives the focus back to the
 * trigger, Tab closes. A click outside closes it. It emits the chosen entry's `id` and closes; a
 * disabled entry can't be chosen. With no entries nothing is rendered.
 */
@Component({
  selector: "app-action-menu",
  standalone: true,
  imports: [AppButtonComponent],
  template: `
    @if (items().length) {
      <div class="menu">
        @if (iconOnly()) {
          <button
            type="button"
            class="menu__trigger"
            aria-haspopup="menu"
            [attr.aria-label]="ariaLabel() || label()"
            [attr.aria-expanded]="open()"
            [disabled]="disabled()"
            (click)="toggle()"
            (keydown)="onTriggerKeydown($event)"
          >
            <i [class]="iconClass() || 'pi pi-ellipsis-h'" aria-hidden="true"></i>
          </button>
        } @else {
          <app-button
            variant="secondary"
            [iconClass]="iconClass()"
            [disabled]="disabled()"
            ariaHasPopup="menu"
            [ariaExpanded]="open()"
            (clicked)="toggle()"
            (keydown)="onTriggerKeydown($event)"
          >
            {{ label() }}
            <i class="pi pi-chevron-down menu__caret" [class.menu__caret--open]="open()" aria-hidden="true"></i>
          </app-button>
        }

        @if (open()) {
          <div #panel class="menu__panel" animate.leave="odl-leave-menu" role="menu" [attr.aria-label]="ariaLabel() || label()" (keydown)="onPanelKeydown($event)">
            @for (item of items(); track item.id) {
              <button
                type="button"
                role="menuitem"
                class="menu__item"
                [class.menu__item--danger]="item.danger"
                [class.menu__item--separated]="item.separatorBefore"
                [disabled]="item.disabled"
                tabindex="-1"
                (click)="choose(item)"
              >
                @if (item.icon) {
                  <i [class]="item.icon" aria-hidden="true"></i>
                }
                <span>{{ item.label }}</span>
              </button>
            }
          </div>
        }
      </div>
    }
  `,
  styleUrl: "./action-menu.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActionMenuComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly panel = viewChild<ElementRef<HTMLElement>>("panel");

  readonly items = input<ActionMenuItem[]>([]);
  /** The trigger's text. */
  readonly label = input<string>("");
  /** The menu's accessible name (defaults to the label). */
  readonly ariaLabel = input<string>("");
  readonly iconClass = input<string>("");
  readonly disabled = input<boolean>(false);
  /** A square "..." button instead of the labelled one; the label becomes its accessible name. */
  readonly iconOnly = input<boolean>(false);

  /** The `id` of the chosen entry. */
  readonly selected = output<string>();

  protected readonly open = signal(false);

  protected toggle(): void {
    if (this.open()) this.close(false);
    else this.openMenu(0);
  }

  protected choose(item: ActionMenuItem): void {
    if (item.disabled) return;
    this.close(true);
    this.selected.emit(item.id);
  }

  protected onTriggerKeydown(event: KeyboardEvent): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.openMenu(0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.openMenu(-1);
    }
  }

  protected onPanelKeydown(event: KeyboardEvent): void {
    const entries = this.entries();
    const at = entries.indexOf(document.activeElement as HTMLButtonElement);

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        entries[(at + 1) % entries.length]?.focus();
        return;
      case "ArrowUp":
        event.preventDefault();
        entries[(at - 1 + entries.length) % entries.length]?.focus();
        return;
      case "Home":
        event.preventDefault();
        entries[0]?.focus();
        return;
      case "End":
        event.preventDefault();
        entries[entries.length - 1]?.focus();
        return;
      case "Escape":
        event.preventDefault();
        this.close(true);
        return;
      case "Tab":
        this.close(false);
        return;
    }
  }

  @HostListener("document:click", ["$event"])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }

  /** `index` -1 means the last entry. */
  private openMenu(index: number): void {
    if (this.disabled()) return;
    this.open.set(true);
    afterNextRender(
      () => {
        const entries = this.entries();
        entries[index < 0 ? entries.length - 1 : index]?.focus();
        this.keepPanelOnScreen();
      },
      { injector: this.injector },
    );
  }

  /**
   * The panel is CSS-anchored to the trigger's edge, which overflows the opposite side of the
   * viewport when the trigger isn't near that edge (e.g. a toolbar button on a narrow screen).
   * Nudge it back on-screen after render — direction-agnostic, since it works from the panel's
   * actual rendered position rather than from `dir`.
   */
  private keepPanelOnScreen(): void {
    const panelEl = this.panel()?.nativeElement;
    if (!panelEl) return;
    panelEl.style.transform = "";
    const margin = 8;
    const rect = panelEl.getBoundingClientRect();
    const overflowEnd = rect.right - (window.innerWidth - margin);
    const overflowStart = margin - rect.left;
    const shift = overflowEnd > 0 ? -overflowEnd : overflowStart > 0 ? overflowStart : 0;
    if (shift) panelEl.style.transform = `translateX(${shift}px)`;
  }

  private close(returnFocus: boolean): void {
    this.open.set(false);
    if (returnFocus)
      this.host.nativeElement.querySelector<HTMLButtonElement>("[aria-haspopup]")?.focus();
  }

  /** The entries that can take the focus. */
  private entries(): HTMLButtonElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ),
    );
  }
}
