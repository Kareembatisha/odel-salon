import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/** One figure of the strip. */
export interface KeyFact {
  label: string;
  value: string;
  /** A smaller line under the value. */
  hint?: string;
  /** PrimeIcons class shown before the hint (a rating's star). */
  hintIcon?: string;
  /** The figure that matters most: larger. */
  strong?: boolean;
  tone?: "default" | "danger";
}

/**
 * KeyFacts — the few figures a details page is read for, as a row of compact tiles under the hero.
 * Wraps from four across to two to one.
 *
 *   <app-key-facts label="Booking summary" [items]="facts" />
 *
 * A description list (`dl`), so a screen reader hears each label with its value.
 */
@Component({
  selector: "app-key-facts",
  standalone: true,
  template: `
    <dl class="facts" [attr.aria-label]="label() || null">
      @for (fact of items(); track fact.label) {
        <div class="facts__item" [class.facts__item--danger]="fact.tone === 'danger'">
          <dt>{{ fact.label }}</dt>
          <dd [class.facts__value--strong]="fact.strong">{{ fact.value }}</dd>
          @if (fact.hint) {
            <dd class="facts__hint">
              @if (fact.hintIcon) {
                <i [class]="fact.hintIcon" aria-hidden="true"></i>
              }
              {{ fact.hint }}
            </dd>
          }
        </div>
      }
    </dl>
  `,
  styleUrl: "./key-facts.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeyFactsComponent {
  readonly items = input<KeyFact[]>([]);
  /** The strip's accessible name. */
  readonly label = input<string>("");
}
