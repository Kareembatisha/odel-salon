import { Injectable, signal } from "@angular/core";

/**
 * RouteLoadingService
 * Central signal-based store for navigation loading state.
 * Wire in layout components via Router.events.
 *
 * The bar only appears when a navigation takes longer than SHOW_DELAY_MS. Fast
 * (cached / already-loaded) navigations never flash it, which reads as calmer
 * and faster than a bar that blinks on every click.
 */
@Injectable({ providedIn: "root" })
export class RouteLoadingService {
  /** How long a navigation must take before the bar is shown. */
  static readonly SHOW_DELAY_MS = 120;
  /** How long the completed bar stays before it is removed. */
  static readonly HIDE_DELAY_MS = 300;

  readonly isLoading = signal(false);
  readonly progress = signal(0);

  private _timer: ReturnType<typeof setInterval> | null = null;
  private _showTimer: ReturnType<typeof setTimeout> | null = null;
  private _hideTimer: ReturnType<typeof setTimeout> | null = null;

  start(): void {
    this._clearAll();
    this.progress.set(10);
    this._showTimer = setTimeout(() => {
      this._showTimer = null;
      this.isLoading.set(true);
      this._simulateProgress();
    }, RouteLoadingService.SHOW_DELAY_MS);
  }

  finish(to = 100): void {
    const wasVisible = this.isLoading();
    this._clearAll();
    if (!wasVisible) {
      // Finished before the bar ever showed: nothing to animate out.
      this.progress.set(0);
      return;
    }
    this.progress.set(to);
    this._hideTimer = setTimeout(() => {
      this._hideTimer = null;
      this.isLoading.set(false);
      this.progress.set(0);
    }, RouteLoadingService.HIDE_DELAY_MS);
  }

  private _simulateProgress(): void {
    this._clearTimer();
    this._timer = setInterval(() => {
      const current = this.progress();
      if (current < 90) {
        const step = Math.random() * 8 + 2;
        this.progress.set(Math.min(current + step, 90));
      } else {
        this._clearTimer();
      }
    }, 250);
  }

  private _clearAll(): void {
    this._clearTimer();
    if (this._showTimer !== null) {
      clearTimeout(this._showTimer);
      this._showTimer = null;
    }
    if (this._hideTimer !== null) {
      clearTimeout(this._hideTimer);
      this._hideTimer = null;
    }
  }

  private _clearTimer(): void {
    if (this._timer !== null) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }
}
