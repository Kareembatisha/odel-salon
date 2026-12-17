import { Injectable, computed, signal } from "@angular/core";

const ENABLED_KEY = "odl_desktop_notifications";
/** A near-silent one-sample WAV — swap for a real alert sound asset when there is one. */
const ALERT_SOUND_URL = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

function readStoredEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The "desktop notifications" toggle — a real Windows/macOS toast via the browser's Web
 * Notification API (`new Notification(...)`), not a native app. It fires as long as the browser
 * is open (even minimized or in another tab), but NOT once the browser itself is fully closed —
 * that would need Push + a service worker, which is a separate feature.
 *
 * The permission prompt only ever appears from {@link requestPermission}, called on an explicit
 * user gesture (the toggle's own click) — never automatically on page load. The user's own
 * enable/disable choice is remembered separately from the browser permission, since a user can
 * grant the permission once and still want the toggle off.
 *
 * Browsers also block autoplay sound until the page has had at least one user interaction — the
 * alert sound is only armed after the first click/keydown anywhere on the page (see the
 * constructor), never eagerly.
 */
@Injectable({ providedIn: "root" })
export class DesktopNotificationService {
  // `supported` MUST be declared (and therefore initialized) before `_permission`: class field
  // initializers run top-to-bottom in declaration order, and `_permission`'s initializer calls
  // `currentPermission()`, which reads `this.supported` — had it come first, `supported` would
  // still be `undefined` at that point, making `currentPermission()` always return "denied"
  // regardless of the real browser permission. That is exactly the bug this fixes.
  readonly supported = typeof window !== "undefined" && "Notification" in window;

  private readonly _enabled = signal(readStoredEnabled());
  private readonly _permission = signal<NotificationPermission>(this.currentPermission());
  private audio: HTMLAudioElement | null = null;
  private soundArmed = false;

  readonly enabled = this._enabled.asReadonly();
  readonly permission = this._permission.asReadonly();
  readonly canShow = computed(
    () => this.supported && this._enabled() && this._permission() === "granted",
  );

  constructor() {
    if (typeof document !== "undefined") {
      const arm = (): void => {
        this.armSound();
        document.removeEventListener("click", arm);
        document.removeEventListener("keydown", arm);
      };
      document.addEventListener("click", arm, { once: true });
      document.addEventListener("keydown", arm, { once: true });
    }

    // Reading `Notification.permission` only once above goes stale the moment the user changes
    // it from the browser's own site-settings panel (the padlock icon) without reloading the
    // page — the Permissions API's `onchange` event is how to notice that live instead.
    if (typeof navigator !== "undefined" && "permissions" in navigator) {
      navigator.permissions
        .query({ name: "notifications" as PermissionName })
        .then((status) => {
          status.onchange = (): void => this._permission.set(this.currentPermission());
        })
        .catch(() => {
          /* Permissions API unsupported for this name in some browsers — permission then only
           * updates via requestPermission(), same as before this fix. */
        });
    }
  }

  /** Must be called from a click handler — browsers ignore `requestPermission()` otherwise. */
  async requestPermission(): Promise<void> {
    if (!this.supported) return;
    const result = await Notification.requestPermission();
    this._permission.set(result);
    this.setEnabled(result === "granted");
  }

  setEnabled(enabled: boolean): void {
    this._enabled.set(enabled);
    try {
      localStorage.setItem(ENABLED_KEY, enabled ? "1" : "0");
    } catch {
      /* storage unavailable (private mode) — the toggle still applies for this session */
    }
  }

  /** Shows the OS toast (if allowed) and plays the alert sound (if armed). `onClick` is optional. */
  show(title: string, body: string, onClick?: () => void): void {
    this.playSound();
    // TEMPORARY diagnostic — remove once the live desktop-toast issue is confirmed fixed.
    // console.log (not .debug): Chrome's console hides "Verbose" level messages by default.
    console.log("[DesktopNotificationService.show]", {
      supported: this.supported,
      enabled: this._enabled(),
      permission: this._permission(),
      canShow: this.canShow(),
    });
    if (!this.canShow()) return;
    try {
      // `renotify` is required alongside a fixed `tag`: without it, a notification reusing a tag
      // that still has an undismissed notification in the OS tray silently replaces it instead of
      // alerting the user again — it shows up updated in the tray, but no new toast banner pops up.
      // TS's own `NotificationOptions` is missing `renotify` even though every browser supports it.
      const options: NotificationOptions & { renotify?: boolean } = {
        body,
        tag: "odl-notification",
        renotify: true,
      };
      const n = new Notification(title, options);
      if (onClick) n.onclick = (): void => onClick();
    } catch (err) {
      // TEMPORARY diagnostic — remove once the live desktop-toast issue is confirmed fixed.
      console.error("[DesktopNotificationService.show] Notification() threw", err);
    }
  }

  private playSound(): void {
    if (!this.soundArmed) return;
    try {
      void this.audio?.play();
    } catch {
      /* ignored — sound is a nice-to-have */
    }
  }

  private armSound(): void {
    if (this.soundArmed || typeof Audio === "undefined") return;
    this.audio = new Audio(ALERT_SOUND_URL);
    this.soundArmed = true;
  }

  private currentPermission(): NotificationPermission {
    return this.supported ? Notification.permission : "denied";
  }
}
