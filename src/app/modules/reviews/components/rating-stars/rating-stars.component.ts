import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

const STARS = [1, 2, 3, 4, 5];

/**
 * Five stars for a 1 – 5 rating: the filled ones in the accent colour, the rest outlined.
 *
 *   <app-rating-stars [value]="4" label="4 out of 5" />
 *
 * Purely visual: the row is an image for assistive technology, named by `label` (already
 * translated by the caller). Values outside 0 – 5 are clamped and fractions rounded.
 */
@Component({
  selector: "app-rating-stars",
  standalone: true,
  template: `
    <span class="stars" role="img" [attr.aria-label]="label()">
      @for (star of stars; track star) {
        <i [class]="star <= filled() ? 'pi pi-star-fill stars__on' : 'pi pi-star stars__off'" aria-hidden="true"></i>
      }
    </span>
  `,
  styles: `
    .stars {
      display: inline-flex;
      gap: 2px;
      font-size: 14px;
      line-height: 1;
    }
    .stars__on {
      color: var(--odl-warning);
    }
    .stars__off {
      color: var(--odl-border-strong, var(--odl-border));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RatingStarsComponent {
  readonly value = input<number>(0);
  readonly label = input<string>("");

  protected readonly stars = STARS;
  protected readonly filled = computed(() => Math.min(5, Math.max(0, Math.round(this.value()))));
}
