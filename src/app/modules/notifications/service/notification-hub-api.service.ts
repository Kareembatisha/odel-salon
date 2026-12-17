import { Injectable, NgZone, OnDestroy, inject } from "@angular/core";
import * as signalR from "@microsoft/signalr";
import { Subject } from "rxjs";

import { environment } from "@env/environment";
import type { NotificationCreatedEvent } from "../model/notification.model";
import type { INotificationHub } from "./notification-hub";

const ACCESS_TOKEN_KEY = "odl_access_token";
/** `/hubs/notifications` has no `/api/v1` — the hub sits at the API's origin, not under it. */
const HUB_PATH = "/hubs/notifications";

/**
 * Real implementation of {@link INotificationHub}: `HubConnectionBuilder` with
 * `withAutomaticReconnect()`, `accessTokenFactory` reading the stored access token,
 * `SelectBranch` invoked after `start()` and again on every reconnect (the server forgets the
 * branch on disconnect), and `NotificationCreated` relayed on {@link notificationCreated$}.
 */
@Injectable()
export class NotificationHubApiService implements INotificationHub, OnDestroy {
  private readonly zone = inject(NgZone);

  private connection: signalR.HubConnection | null = null;
  private selectedBranchId: number | null = null;

  private readonly _notificationCreated$ = new Subject<NotificationCreatedEvent>();
  readonly notificationCreated$ = this._notificationCreated$.asObservable();

  connect(branchId: number | null): void {
    this.selectedBranchId = branchId;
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
      void connection.invoke("SelectBranch", this.selectedBranchId);
    });

    this.connection = connection;
    void connection.start().then(() => connection.invoke("SelectBranch", this.selectedBranchId));
  }

  selectBranch(branchId: number | null): void {
    this.selectedBranchId = branchId;
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      void this.connection.invoke("SelectBranch", branchId);
    }
  }

  disconnect(): void {
    void this.connection?.stop();
    this.connection = null;
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
