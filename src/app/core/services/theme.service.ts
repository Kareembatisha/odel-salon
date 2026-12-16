import { Injectable, computed, effect, signal } from "@angular/core";

import { prefersReducedMotion } from "../theme/motion";

export type ThemeMode = "light" | "dark";

/** The slice of the View Transitions API used here (not in every TS lib version). */
interface ViewTransitionLike {
  finished: Promise<void>;
}
type DocumentWithTransitions = Document & {
  startViewTransition?: (update: () => void) => ViewTransitionLike;
};

const STORAGE_KEY = "odl_theme";

function readStoredTheme(): ThemeMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/**
 * ThemeService — light/dark mode.
 *
 * Light is the default (no OS-preference sniffing: the product decision is
 * "light unless the person chooses dark"). The choice is persisted and applied
 * as <html data-theme>, which both the SCSS tokens (CSS variables) and the
 * PrimeNG preset (darkModeSelector) key off. index.html applies the persisted
 * value before Angular boots, so there is no flash of the wrong theme.
 */
@Injectable({ providedIn: "root" })
export class ThemeService {
  private readonly _mode = signal<ThemeMode>(readStoredTheme());

  readonly mode = this._mode.asReadonly();
  readonly isDark = computed(() => this._mode() === "dark");

  constructor() {
    effect(() => this.apply(this._mode()));
    // Enable colour transitions only after first paint, so the initial theme
    // never animates in from the wrong palette.
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => document.documentElement.classList.add("odl-theme-ready"));
    }
  }

  setTheme(mode: ThemeMode): void {
    const commit = (): void => {
      this._mode.set(mode);
      this.apply(mode);
    };
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      /* storage unavailable (private mode) — theme still applies for this session */
    }
    if (mode === this._mode()) return;
    this.crossfade(commit);
  }

  toggle(): void {
    this.setTheme(this.isDark() ? "light" : "dark");
  }

  /**
   * Runs the theme change inside a View Transition, so the whole screen dissolves from one palette to the
   * other instead of each element repainting on its own. Falls back to an instant change where the API is
   * missing, before first paint, or under reduced motion.
   */
  private crossfade(commit: () => void): void {
    const root = document.documentElement;
    const doc = document as DocumentWithTransitions;
    if (
      !root.classList.contains("odl-theme-ready") ||
      typeof doc.startViewTransition !== "function" ||
      prefersReducedMotion()
    ) {
      commit();
      return;
    }
    root.classList.add("odl-theming");
    // `commit()` alone is enough: it sets the signal the `effect()` above
    // and every template binding read it through, and Angular's own
    // scheduler picks that dirty state up on its own. An explicit
    // `ApplicationRef.tick()` here used to force that flush synchronously
    // (so bindings were part of the "new" transition picture, not a late
    // flicker), but this callback can run while Angular's zone is already
    // mid-flush from the click that triggered it — calling `tick()` again
    // in that window throws NG0101 ("ApplicationRef.tick is called
    // recursively"), which crashed the whole app. A same-frame flicker is
    // a far smaller cost than that.
    const transition = doc.startViewTransition(commit);
    const done = (): void => root.classList.remove("odl-theming");
    transition.finished.then(done, done);
  }

  private apply(mode: ThemeMode): void {
    document.documentElement.setAttribute("data-theme", mode);
  }
}
