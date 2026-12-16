import {
  DestroyRef,
  Directive,
  ElementRef,
  NgZone,
  effect,
  inject,
  input,
  untracked,
} from "@angular/core";

import { MOTION, prefersReducedMotion } from "@core/theme/motion";

import {
  NumericTemplate,
  easeOutExpo,
  parseNumeric,
  renderNumeric,
} from "@shared/utils/count-up.util";

/**
 * Counts a displayed number up to its value.
 *
 *   <span class="stat__value u-num" [odlCountUp]="value()"></span>
 *
 * - Pass the already-formatted string (or a number). Prefix, suffix, separators and digit script are
 *   kept as the formatter produced them; only the digits move.
 * - First render: counts from 0. Later changes (a refresh): counts from the previous value and gives the
 *   number one soft pulse, so a change is noticed without any other chrome.
 * - Values with no number, or more than one ("09:30", "5 / 8"), are shown as-is.
 * - Without a real browser (no matchMedia) or under `prefers-reduced-motion` the final text is written at
 *   once. The element's text is always the true value when the animation is not running.
 *
 * The host must have no Angular-managed children: the directive owns its text.
 */
@Directive({ selector: "[odlCountUp]", standalone: true })
export class CountUpDirective {
  readonly odlCountUp = input.required<string | number>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);

  private frame: number | null = null;
  private shown: number | null = null; // last integer value on screen
  private template: NumericTemplate | null = null;
  private first = true;

  constructor() {
    effect(() => {
      const target = String(this.odlCountUp());
      untracked(() => this.update(target));
    });
    inject(DestroyRef).onDestroy(() => this.cancel());
    this.el.addEventListener("animationend", this.onAnimationEnd);
  }

  private readonly onAnimationEnd = (): void => {
    this.el.classList.remove("odl-bump");
  };

  private update(target: string): void {
    this.cancel();
    const next = parseNumeric(target);
    const wasFirst = this.first;
    this.first = false;

    const canAnimate =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      typeof requestAnimationFrame === "function" &&
      !prefersReducedMotion();
    if (!next || !canAnimate) {
      this.finish(target, next);
      return;
    }

    const from = wasFirst || this.shown === null ? 0 : this.shown;
    if (from === next.value) {
      this.finish(target, next);
      return;
    }
    if (!wasFirst) this.el.classList.add("odl-bump");

    const duration = wasFirst ? MOTION.reveal : MOTION.slow;
    this.template = next;
    this.el.textContent = renderNumeric(next, from);
    const start = performance.now();

    this.zone.runOutsideAngular(() => {
      const tick = (now: number): void => {
        const t = Math.min(1, (now - start) / duration);
        const value = from + (next.value - from) * easeOutExpo(t);
        if (t < 1) {
          this.el.textContent = renderNumeric(next, value);
          this.shown = Math.round(value);
          this.frame = requestAnimationFrame(tick);
        } else {
          this.frame = null;
          this.finish(target, next);
        }
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  private finish(target: string, next: NumericTemplate | null): void {
    this.el.textContent = target;
    this.shown = next ? next.value : null;
    this.template = next;
  }

  private cancel(): void {
    if (this.frame !== null) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }
  }
}
