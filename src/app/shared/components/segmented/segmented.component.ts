import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from "@angular/core";

import { SlideIndicatorDirective } from "@shared/directives/slide-indicator.directive";

/** One choice: its value, the (already translated) label and, optionally, why it can't be picked yet. */
export interface SegmentOption<T extends string | number = string | number> {
  value: T;
  label: string;
  disabled?: boolean;
  /** Tooltip, e.g. "Coming soon" on a disabled choice. */
  title?: string;
}

/**
 * SegmentedComponent — a pill-shaped single choice among a few options (WAI-ARIA radio group).
 *
 *   <app-segmented [options]="opts" [value]="limit()" ariaLabel="Discount limit" (changed)="set($event)" />
 *
 * Controlled: it never changes `value` itself, it emits `changed` and the parent decides. A disabled
 * option can't be picked or focused by arrows. Arrow keys follow the reading direction (flip in RTL)
 * and select as they move, like native radios; Home / End jump to the ends.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-segmented",
  standalone: true,
  imports: [SlideIndicatorDirective],
  template: `
    <div class="seg" role="radiogroup" odlSlider=".seg__option--active" [attr.aria-label]="ariaLabel() || null" (keydown)="onKeydown($event)">
      @for (o of options(); track o.value) {
        <button
          type="button"
          role="radio"
          class="seg__option"
          [class.seg__option--active]="o.value === value()"
          [attr.aria-checked]="o.value === value()"
          [attr.aria-disabled]="o.disabled || disabled() ? true : null"
          [attr.tabindex]="o.value === value() ? 0 : -1"
          [attr.title]="o.title || null"
          (click)="select(o)"
        >
          {{ o.label }}
        </button>
      }
    </div>
  `,
  styleUrl: "./segmented.component.scss",
})
export class SegmentedComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly options = input.required<SegmentOption[]>();
  readonly value = input.required<string | number>();
  /** Names the group for screen readers. */
  readonly ariaLabel = input<string>("");
  /** Turns the whole control off (read-only page). */
  readonly disabled = input<boolean>(false);

  readonly changed = output<string | number>();

  protected select(option: SegmentOption): void {
    if (this.disabled() || option.disabled || option.value === this.value()) return;
    this.changed.emit(option.value);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.disabled()) return;
    const opts = this.options();
    const buttons = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    );
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current === -1) return;

    const rtl = getComputedStyle(this.host.nativeElement).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";

    let step: 1 | -1;
    let from = current;
    switch (event.key) {
      case forward:
      case "ArrowDown":
        step = 1;
        break;
      case backward:
      case "ArrowUp":
        step = -1;
        break;
      case "Home":
        step = 1;
        from = -1;
        break;
      case "End":
        step = -1;
        from = opts.length;
        break;
      default:
        return;
    }

    event.preventDefault();
    // the next choice that can be picked (wrapping round)
    for (let i = 1; i <= opts.length; i++) {
      const idx = (((from + step * i) % opts.length) + opts.length) % opts.length;
      if (!opts[idx].disabled) {
        buttons[idx].focus();
        this.select(opts[idx]);
        return;
      }
    }
  }
}
