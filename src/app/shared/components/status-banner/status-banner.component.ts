import { ChangeDetectionStrategy, Component, input } from "@angular/core";

export type BannerTone = "danger" | "warning" | "success" | "info" | "neutral";

/**
 * StatusBanner — a coloured note about the state a record is in, above its details: what happened,
 * why and what is owed. The body is whatever you put inside.
 *
 *   <app-status-banner tone="danger" icon="pi pi-times-circle" title="Cancelled by the branch">
 *     <p>The barber is sick and no other barber is available.</p>
 *   </app-status-banner>
 */
@Component({
  selector: "app-status-banner",
  standalone: true,
  template: `
    <section class="banner" [class]="'banner banner--' + tone()" [attr.aria-label]="title()">
      <i [class]="icon()" class="banner__icon" aria-hidden="true"></i>
      <div class="banner__body">
        <p class="banner__title">{{ title() }}</p>
        <div class="banner__content"><ng-content /></div>
      </div>
    </section>
  `,
  styleUrl: "./status-banner.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBannerComponent {
  readonly tone = input<BannerTone>("neutral");
  /** PrimeIcons class. */
  readonly icon = input<string>("pi pi-info-circle");
  readonly title = input.required<string>();
}
