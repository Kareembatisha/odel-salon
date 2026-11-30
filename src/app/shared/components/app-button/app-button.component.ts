import { NgTemplateOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { RouterLink } from "@angular/router";

/**
 * AppButton — the one button of the design system.
 *
 *   primary    solid gold      main action on a screen (one per view)
 *   secondary  neutral         Cancel, Back
 *   outline    gold outline    secondary action next to a primary one
 *   danger     solid red       destructive confirm (Delete, Cancel booking)
 *   ghost      no chrome       tertiary / icon-only actions
 *   export     neutral + icon  Export / download actions
 *
 * Usage:
 *   <app-button variant="primary" iconClass="pi pi-plus" (clicked)="add()">Add branch</app-button>
 *
 * A button that GOES somewhere is a real link (right-click, open in a new tab, announced as a link):
 *   <app-button variant="secondary" [link]="['/main/customers', 12]">Profile</app-button>
 *   <app-button variant="primary" href="tel:+201001234567">Call</app-button>
 */
export type ButtonVariant = "primary" | "outline" | "secondary" | "danger" | "ghost" | "export";
export type ButtonSize = "sm" | "md" | "lg";

@Component({
  selector: "app-button",
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: "./app-button.component.html",
  styleUrl: "./app-button.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppButtonComponent {
  variant = input<ButtonVariant>("primary");
  size = input<ButtonSize>("md");
  type = input<"button" | "submit" | "reset">("button");
  disabled = input<boolean>(false);
  /** Replaces the icon with a spinner and blocks clicks. */
  loading = input<boolean>(false);
  /** PrimeIcons class for a leading icon, e.g. "pi pi-download". */
  iconClass = input<string>("");
  /** Stretch to the container width (stacked mobile footers, auth forms). */
  fullWidth = input<boolean>(false);
  /** Accessible name for icon-only buttons. */
  ariaLabel = input<string | null>(null);

  /** Makes it a link to an external address (`tel:`, `mailto:`, `https:`). */
  href = input<string | null>(null);
  /** Makes it a link inside the app (router commands). */
  link = input<string | readonly unknown[] | null>(null);
  /** With `href`: opens the address in a new tab (maps, docs) without handing it the opener. */
  external = input<boolean>(false);
  /** Query parameters of the internal link. */
  queryParams = input<Record<string, unknown> | null>(null);
  /** For a button that opens a menu: announces the popup and whether it is open. */
  ariaHasPopup = input<"menu" | null>(null);
  ariaExpanded = input<boolean | null>(null);

  clicked = output<MouseEvent>();

  protected onClick(event: MouseEvent): void {
    if (this.disabled() || this.loading()) return;
    this.clicked.emit(event);
  }
}
