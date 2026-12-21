import { Injectable, NgZone, OnDestroy, inject } from "@angular/core";
import { NEVER, Subject, Subscription, timer } from "rxjs";

import { MockDb } from "@core/mock/mock-db";
import type { NotificationCreatedEvent } from "../model/notification.model";
import type { INotificationHub } from "./notification-hub";

/** How often the mock pretends a live alert arrives, roughly (ms). */
const MOCK_ALERT_EVERY_MS = 45_000;

/**
 * Mock implementation of {@link INotificationHub}: no network connection at all — a timer
 * occasionally replays one of the mock's seeded notifications as a fake live push, so the
 * toast / sound / OS-notification path can be exercised without a backend.
 */
@Injectable()
export class NotificationHubMockService implements INotificationHub, OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly db = inject(MockDb);

  private sub: Subscription | null = null;
  private selectedBranchId: number | null = null;

  private readonly _notificationCreated$ = new Subject<NotificationCreatedEvent>();
  readonly notificationCreated$ = this._notificationCreated$.asObservable();
  /** No network, so the mock feed never drops. */
  readonly reconnected$ = NEVER;

  connect(branchId: number | null): void {
    this.selectedBranchId = branchId;
    this.sub?.unsubscribe();
    this.sub = timer(MOCK_ALERT_EVERY_MS, MOCK_ALERT_EVERY_MS).subscribe(() => {
      this.zone.run(() => this.emitMockAlert());
    });
  }

  selectBranch(branchId: number | null): void {
    this.selectedBranchId = branchId;
  }

  disconnect(): void {
    this.sub?.unsubscribe();
    this.sub = null;
  }

  ngOnDestroy(): void {
    this.disconnect();
  }

  private emitMockAlert(): void {
    const candidates = this.db.notifications.filter(
      (n) =>
        this.selectedBranchId == null ||
        n.branchId === null ||
        n.branchId === this.selectedBranchId,
    );
    if (candidates.length === 0) return;
    const source = candidates[Math.floor(Math.random() * candidates.length)];

    const id = this.db.nextNotificationId++;
    const now = new Date().toISOString().replace("Z", "");
    this.db.notifications.unshift({ ...source, id, createdAt: now, readByCurrentUser: false });

    this._notificationCreated$.next({
      id,
      type: source.type,
      titleAr: source.titleAr,
      titleEn: source.titleEn,
      bodyAr: source.bodyAr,
      bodyEn: source.bodyEn,
      branchId: source.branchId,
      branchNameAr: source.branchNameAr,
      branchNameEn: source.branchNameEn,
      bookingId: source.bookingId,
      bookingNumber: source.bookingNumber,
      cardPaymentId: source.cardPaymentId,
      supportMessageId: source.supportMessageId,
      createdAt: now,
    });
  }
}
