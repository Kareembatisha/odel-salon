import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { RouterLink } from "@angular/router";

/**
 * DetailsHero — the top of a details page: back link, an optional leading visual (an avatar), the
 * title with its badges, a one-line summary and the page's actions.
 *
 *   <app-details-hero title="OD-000482" subtitle="Fri, Nov 20 · 7:00 PM" backLink="/main/bookings" backLabel="Back to bookings">
 *     <app-avatar dhLead … />
 *     <app-status-badge dhBadges …>Started</app-status-badge>
 *     <div dhActions> <app-button …/> <app-action-menu …/> </div>
 *   </app-details-hero>
 *
 * Slots: `dhLead`, `dhBadges` (next to the title), `dhActions` (the primary action first, then the
 * "More actions" menu) and the default slot (extra lines under the summary). The actions wrap under
 * the text on a narrow screen. The title is the page's only `h1`.
 */
@Component({
  selector: "app-details-hero",
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (backLink()) {
      <a class="back" [routerLink]="backLink()">
        <i class="pi pi-arrow-left" aria-hidden="true"></i>{{ backLabel() }}
      </a>
    }
    <header class="odl-card hero">
      <div class="hero__lead"><ng-content select="[dhLead]" /></div>
      <div class="hero__text">
        <div class="hero__title-row">
          <h1 class="hero__title">{{ title() }}</h1>
          <ng-content select="[dhBadges]" />
        </div>
        @if (subtitle()) {
          <p class="hero__subtitle">{{ subtitle() }}</p>
        }
        <ng-content />
      </div>
      <div class="hero__actions"><ng-content select="[dhActions]" /></div>
    </header>
  `,
  styleUrl: "./details-hero.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailsHeroComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>("");
  /** Router commands of the page this one came from. */
  readonly backLink = input<string | readonly unknown[] | null>(null);
  readonly backLabel = input<string>("");
}
