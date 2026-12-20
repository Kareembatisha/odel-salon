import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * DetailsHero — the top of a details page: an optional leading visual (an avatar), the
 * title with its badges, a one-line summary and the page's actions.
 *
 *   <app-details-hero title="OD-000482" subtitle="Fri, Nov 20 · 7:00 PM">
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
    template: `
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
}
