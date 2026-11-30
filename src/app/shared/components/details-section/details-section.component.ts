import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * DetailsSection — a titled card of a details page, with an optional link or button on the title row.
 *
 *   <app-details-section title="Services">
 *     <a dsAction routerLink="…">All bookings (14)</a>
 *     …content…
 *   </app-details-section>
 */
@Component({
  selector: "app-details-section",
  standalone: true,
  template: `
    <section class="odl-card section" [attr.aria-labelledby]="'ds-' + id">
      <div class="section__head">
        <h2 class="section__title" [id]="'ds-' + id">{{ title() }}</h2>
        <ng-content select="[dsAction]" />
      </div>
      <ng-content />
    </section>
  `,
  styleUrl: "./details-section.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailsSectionComponent {
  private static next = 0;
  protected readonly id = DetailsSectionComponent.next++;

  readonly title = input.required<string>();
}
