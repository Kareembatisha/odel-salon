import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnInit,
  inject,
  signal,
} from "@angular/core";
import { Router } from "@angular/router";
import { TranslateModule } from "@ngx-translate/core";

import { NotificationItem, NotificationState } from "../../model/notification.model";
import { NotificationsService } from "../../service/notifications.service";
import { DesktopNotificationService } from "../../service/desktop-notification.service";
import { notificationTargetRoute } from "../../utils/notification-target.util";
import { notificationAgeLabel } from "../../utils/notification-time.util";

/** Bell badge caps at this; shows "9+" past it. */
const MAX_BADGE = 9;

/**
 * Header bell: a Facebook-style dropdown of recent notifications, mirroring the profile menu's
 * own open/close pattern (signal + outside-click + Escape) — see `Header`. Lives entirely inside
 * `.hd__tools`, independent of the profile menu.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-notification-bell",
  standalone: true,
  imports: [TranslateModule],
  templateUrl: "./notification-bell.html",
  styleUrl: "./notification-bell.scss",
})
export class NotificationBell implements OnInit {
  private readonly el = inject(ElementRef);
  private readonly router = inject(Router);
  protected readonly service = inject(NotificationsService);
  protected readonly desktop = inject(DesktopNotificationService);

  protected readonly open = signal(false);

  protected isResolved(item: NotificationItem): boolean {
    return item.state === NotificationState.Resolved;
  }

  protected badgeLabel(): string {
    const count = this.service.unreadCount();
    return count > MAX_BADGE ? `${MAX_BADGE}+` : `${count}`;
  }

  protected ageOf(item: NotificationItem): { key: string; count: number } {
    return notificationAgeLabel(item.createdAt);
  }

  ngOnInit(): void {
    this.service.start();
  }

  protected toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) this.service.load();
  }

  protected markAllAsRead(): void {
    this.service.markAllAsRead();
  }

  protected toggleDesktopAlerts(): void {
    if (this.desktop.enabled()) {
      this.desktop.setEnabled(false);
      return;
    }
    void this.desktop.requestPermission();
  }

  protected openItem(item: NotificationItem): void {
    this.open.set(false);
    this.service.markAsRead(item.id);
    const target = notificationTargetRoute(item.type, {
      bookingId: item.bookingId,
      supportMessageId: item.supportMessageId,
    });
    if (target) void this.router.navigateByUrl(target);
  }

  @HostListener("document:click", ["$event"])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.el.nativeElement.contains(event.target)) this.open.set(false);
  }

  @HostListener("document:keydown.escape")
  protected onEscape(): void {
    this.open.set(false);
  }
}
