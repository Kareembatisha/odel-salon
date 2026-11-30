import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/** One row of the list. */
export interface InfoItem {
  label: string;
  value: string;
  /** Makes the value a link (`tel:`, `mailto:`). */
  href?: string;
  /** Keep the value left-to-right inside an RTL page (phones, emails). */
  ltr?: boolean;
  /** PrimeIcons class shown before the label. */
  icon?: string;
}

/**
 * InfoList — label / value rows with a hairline between them: the quiet way to list a record's
 * secondary facts (no box per fact).
 *
 *   <app-info-list [items]="[{ label: 'Branch', value: 'Nasr City' }]" />
 */
@Component({
  selector: "app-info-list",
  standalone: true,
  template: `
    <dl class="info">
      @for (item of items(); track item.label) {
        <div class="info__row">
          <dt>
            @if (item.icon) {
              <i [class]="item.icon" aria-hidden="true"></i>
            }
            {{ item.label }}
          </dt>
          <dd>
            @if (item.href) {
              <a [attr.href]="item.href" [attr.dir]="item.ltr ? 'ltr' : null">{{ item.value }}</a>
            } @else {
              <span [attr.dir]="item.ltr ? 'ltr' : null">{{ item.value }}</span>
            }
          </dd>
        </div>
      }
    </dl>
  `,
  styleUrl: "./info-list.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InfoListComponent {
  readonly items = input<InfoItem[]>([]);
}
