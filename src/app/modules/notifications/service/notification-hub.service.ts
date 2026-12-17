import { Injectable, NgZone, OnDestroy, inject } from "@angular/core";
import * as signalR from "@microsoft/signalr";
import { Subject, Subscription, timer } from "rxjs";

import { environment } from "@env/environment";
import { MockDb } from "@core/mock/mock-db";
import type { NotificationCreatedEvent } from "../model/notification.model";

const ACCESS_TOKEN_KEY = "odl_access_token";
/** `/hubs/notifications` has no `/api/v1` — the hub sits at the API's origin, not under it. */
const HUB_PATH = "/hubs/notifications";

/** How often the mock pretends a live alert arrives, roughly (ms). */
const MOCK_ALERT_EVERY_MS = 45_000;

/**
 * Wraps the SignalR hub `/hubs/notifications` (contract: connect → `SelectBranch` → listen for
 * `NotificationCreated`). Not a repository — it's a push channel, not a REST call — so it branches
 * internally on `environment.useMock` instead of having separate DI-bound implementations:
 *
 * - **mock**: no network connection at all; a timer occasionally replays one of the mock's seeded
 *   notifications as a fake live push, so the toast / sound / OS-notification path can be
 *   exercised without a backend.
 * - **real**: `HubConnectionBuilder` with `withAutomaticReconnect()`, `accessTokenFactory` reading
 *   the stored access token, `SelectBranch` invoked after `start()` and again on every reconnect
 *   (the server forgets the branch on disconnect), and `NotificationCreated` relayed on
 *   {@link notificationCreated$}.
 */
@Injectable({ providedIn: "root" })
export class NotificationHubService implements OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly db = environment.useMock ? inject(MockDb) : null;

  private connection: signalR.HubConnection | null = null;
  private mockSub: Subscription | null = null;
  private selectedBranchId: number | null | undefined = undefined;

  private readonly _notificationCreated$ = new Subject<NotificationCreatedEvent>();
  /** Emits every time the hub (real or mocked) pushes a `NotificationCreated` event. */
  readonly notificationCreated$ = this._notificationCreated$.asObservable();

  /** Connects and selects `branchId` (null = every branch). Safe to call again to reconnect. */
  connect(branchId: number | null): void {
    this.selectedBranchId = branchId;
    if (environment.useMock) {
      this.startMock();
      return;
    }
    this.startReal();
  }

  /** Re-selects the branch — call again whenever the selected branch changes. */
  selectBranch(branchId: number | null): void {
    this.selectedBranchId = branchId;
    if (environment.useMock) return;
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      void this.connection.invoke("SelectBranch", branchId);
    }
  }

  disconnect(): void {
    this.mockSub?.unsubscribe();
    this.mockSub = null;
    void this.connection?.stop();
    this.connection = null;
  }

  ngOnDestroy(): void {
    this.disconnect();
  }

  // ----------------------------------------------------------
  // Mock transport
  // ----------------------------------------------------------

  private startMock(): void {
    this.mockSub?.unsubscribe();
    this.mockSub = timer(MOCK_ALERT_EVERY_MS, MOCK_ALERT_EVERY_MS).subscribe(() => {
      this.zone.run(() => this.emitMockAlert());
    });
  }

  private emitMockAlert(): void {
    const db = this.db;
    if (!db) return;
    const candidates = db.notifications.filter(
      (n) => this.selectedBranchId == null || n.branchId === null || n.branchId === this.selectedBranchId,
    );
    if (candidates.length === 0) return;
    const source = candidates[Math.floor(Math.random() * candidates.length)];

    const id = db.nextNotificationId++;
    const now = new Date().toISOString().replace("Z", "");
    db.notifications.unshift({ ...source, id, createdAt: now, readByCurrentUser: false });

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

  // ----------------------------------------------------------
  // Real transport
  // ----------------------------------------------------------

  private startReal(): void {
    if (this.connection) return;

    const hubUrl = `${environment.apiUrl.replace(/\/api\/v1\/?$/, "")}${HUB_PATH}`;
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, { accessTokenFactory: () => localStorage.getItem(ACCESS_TOKEN_KEY) ?? "" })
      .withAutomaticReconnect()
      .build();

    connection.on("NotificationCreated", (event: NotificationCreatedEvent) => {
      this.zone.run(() => this._notificationCreated$.next(event));
    });

    // The server forgets the branch selection on disconnect — re-select after every reconnect.
    connection.onreconnected(() => {
      void connection.invoke("SelectBranch", this.selectedBranchId ?? null);
    });

    this.connection = connection;
    void connection
      .start()
      .then(() => connection.invoke("SelectBranch", this.selectedBranchId ?? null));
  }
}
