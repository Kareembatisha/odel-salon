import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from "@angular/core";

/**
 * Lets a row of choices (tabs, a segmented control) share ONE moving indicator.
 *
 *   <div class="tabs" odlSlider=".tabs__tab--active"> …buttons… </div>
 *
 * The directive only measures: it writes the active item's box to CSS variables on the host
 * (`--slide-x`, `--slide-y`, `--slide-w`, `--slide-h`, in px from the host's top-left) and toggles two
 * classes. The component draws the indicator itself (a pseudo-element) from those variables:
 *
 *   `odl-slider--on`     an active item exists, so show the indicator
 *   `odl-slider--ready`  it has been placed once, so from now on animate it (never glide in on load)
 *
 * It re-measures when classes or children change (MutationObserver) and when the host or the active
 * item is resized (ResizeObserver: web fonts, a tab count growing), and when the page's `dir` / `lang` change. Positions are
 * physical (`offsetLeft`), so the indicator is positioned with `left: 0`; that is correct in RTL too.
 * Without a real browser (no observers) nothing is written, and components keep a static fallback.
 */
@Directive({ selector: "[odlSlider]", standalone: true, host: { class: "odl-slider" } })
export class SlideIndicatorDirective {
  /** CSS selector of the active item inside the host. */
  readonly odlSlider = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private mutations: MutationObserver | null = null;
  private resizes: ResizeObserver | null = null;
  private frame: number | null = null;
  private observedActive: Element | null = null;

  constructor() {
    afterNextRender(() => {
      if (typeof MutationObserver === "undefined") return;
      this.mutations = new MutationObserver(() => this.schedule());
      this.mutations.observe(this.host, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["class", "aria-checked", "aria-selected"],
      });
      // A language switch can flip the direction without resizing anything: items change sides.
      this.mutations.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["dir", "lang"],
      });
      if (typeof ResizeObserver !== "undefined") {
        this.resizes = new ResizeObserver(() => this.schedule());
        this.resizes.observe(this.host);
      }
      this.measure();
    });
    inject(DestroyRef).onDestroy(() => {
      this.mutations?.disconnect();
      this.resizes?.disconnect();
      if (this.frame !== null) cancelAnimationFrame(this.frame);
    });
  }

  private schedule(): void {
    if (this.frame !== null || typeof requestAnimationFrame !== "function") return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.measure();
    });
  }

  private measure(): void {
    const active = this.host.querySelector<HTMLElement>(this.odlSlider());
    if (!active) {
      this.host.classList.remove("odl-slider--on");
      return;
    }
    if (this.resizes && active !== this.observedActive) {
      if (this.observedActive) this.resizes.unobserve(this.observedActive);
      this.resizes.observe(active);
      this.observedActive = active;
    }
    const style = this.host.style;
    style.setProperty("--slide-x", `${active.offsetLeft}px`);
    style.setProperty("--slide-y", `${active.offsetTop}px`);
    style.setProperty("--slide-w", `${active.offsetWidth}px`);
    style.setProperty("--slide-h", `${active.offsetHeight}px`);
    this.host.classList.add("odl-slider--on");
    if (
      !this.host.classList.contains("odl-slider--ready") &&
      typeof requestAnimationFrame === "function"
    ) {
      requestAnimationFrame(() => this.host.classList.add("odl-slider--ready"));
    }
  }
}
