import { Injectable, computed, inject, signal } from "@angular/core";
import { Router } from "@angular/router";
import { Subscription, catchError, finalize, map, of } from "rxjs";

import { NotificationService as ToastService } from "@core/services/notification.service";
import { LanguageService } from "@core/services/language.service";
import { NotificationItem, NotificationType } from "../model/notification.model";
import { NOTIFICATION_REPOSITORY } from "../repository/notification.repository";
import { NOTIFICATION_HUB } from "./notification-hub";
import { DesktopNotificationService } from "./desktop-notification.service";
import { notificationTargetRoute } from "../utils/notification-target.util";

/** The bell dropdown's page size — it shows a short recent list, not a full paged queue. */
export const NOTIFICATIONS_PAGE_SIZE = 20;

/**
 * State behind the header's notification bell: the recent list, the unread badge, and the live
 * SignalR feed ({@link NOTIFICATION_HUB}). `branchId` is optional throughout — omitted means
 * every branch, matching the API's own default.
 *
 * On every live `NotificationCreated` push: reload the unread count (and the list, if open), toast
 * it, and show the OS notification when the user has turned that on (`DesktopNotificationService`).
 */
@Injectable({ providedIn: "root" })
export class NotificationsService {
  private readonly repository = inject(NOTIFICATION_REPOSITORY);
  private readonly hub = inject(NOTIFICATION_HUB);
  private readonly desktop = inject(DesktopNotificationService);
  private readonly toast = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  private readonly _items = signal<NotificationItem[]>([]);
  private readonly _unreadCount = signal(0);
  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _branchId = signal<number | undefined>(undefined);

  private inFlight?: Subscription;
  private started = false;

  readonly items = this._items.asReadonly();
  readonly unreadCount = this._unreadCount.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly hasUnread = computed(() => this._unreadCount() > 0);

  /** Connects the live feed and loads the unread count. Safe to call more than once. */
  start(branchId?: number): void {
    this._branchId.set(branchId);
    this.refreshUnreadCount();
    if (this.started) {
      this.hub.selectBranch(branchId ?? null);
      return;
    }
    this.started = true;
    this.hub.connect(branchId ?? null);
    this.hub.notificationCreated$.subscribe((event) => this.onLiveAlert(event));
    this.hub.reconnected$.subscribe(() => this.catchUp());
  }

  /** Re-selects the branch for the live feed and reloads the badge/list for it. */
  selectBranch(branchId?: number): void {
    this._branchId.set(branchId);
    this.hub.selectBranch(branchId ?? null);
    this.refreshUnreadCount();
    if (this._loaded()) this.load();
  }

  /** Loads (or reloads) the dropdown's list. */
  load(): void {
    this.inFlight?.unsubscribe();
    this._loading.set(true);

    this.inFlight = this.repository
      .getNotifications({
        branchId: this._branchId(),
        pageNumber: 1,
        pageSize: NOTIFICATIONS_PAGE_SIZE,
      })
      .pipe(
        map((res) => {
          if (!res.status) throw new Error(res.message);
          return res;
        }),
        catchError(() => of(null)),
        finalize(() => this._loading.set(false)),
      )
      .subscribe((res) => {
        if (!res) return;
        this._items.set(res.data ?? []);
        this._loaded.set(true);
        const unread = res.meta?.additionalData?.["unreadCount"];
        if (typeof unread === "number") this._unreadCount.set(unread);
      });
  }

  refreshUnreadCount(): void {
    this.repository
      .getUnreadCount(this._branchId())
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        if (res?.data) this._unreadCount.set(res.data.unreadCount);
      });
  }

  /** Marks one notification read (its click already navigated) and reflects it immediately. */
  markAsRead(id: number): void {
    const item = this._items().find((n) => n.id === id);
    if (item?.isRead) return;

    this._items.update((items) => items.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    this._unreadCount.update((count) => Math.max(0, count - 1));

    this.repository.markAsRead({ ids: [id] }).subscribe();
  }

  /** Marks every notification of the selected branch (or all, if none selected) as read. */
  markAllAsRead(): void {
    const branchId = this._branchId() ?? null;
    this._items.update((items) => items.map((n) => ({ ...n, isRead: true })));
    this._unreadCount.set(0);

    this.repository.markAsRead({ branchId }).subscribe();
  }

  // ----------------------------------------------------------
  // Live alerts
  // ----------------------------------------------------------

  /** Fetches what may have arrived while the feed was down. */
  private catchUp(): void {
    this.refreshUnreadCount();
    if (this._loaded()) this.load();
  }

  private onLiveAlert(event: {
    type: NotificationType;
    titleAr: string;
    titleEn: string;
    bodyAr: string;
    bodyEn: string;
    bookingId: number | null;
    supportMessageId: number | null;
  }): void {
    this.catchUp();

    const ar = this.language.currentLang() === "ar";
    const title = ar ? event.titleAr : event.titleEn;
    const body = ar ? event.bodyAr : event.bodyEn;

    this.toast.info(title, body);

    const target = notificationTargetRoute(event.type, {
      bookingId: event.bookingId,
      supportMessageId: event.supportMessageId,
    });
    this.desktop.show(
      title,
      body,
      target
        ? () => {
            window.focus();
            void this.router.navigateByUrl(target);
          }
        : undefined,
    );
  }
}
