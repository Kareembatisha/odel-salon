import { Injectable, NgZone, OnDestroy, inject } from "@angular/core";
import * as signalR from "@microsoft/signalr";
import { Subject, firstValueFrom } from "rxjs";

import { environment } from "@env/environment";
import { AuthService } from "../../auth/service/auth.service";
import type { NotificationCreatedEvent } from "../model/notification.model";
import type { INotificationHub } from "./notification-hub";

const ACCESS_TOKEN_KEY = "odl_access_token";
/** `/hubs/notifications` has no `/api/v1` — the hub sits at the API's origin, not under it. */
const HUB_PATH = "/hubs/notifications";
/** Treat a token as expired slightly before its real `exp` to cover request latency. */
const EXPIRY_SKEW_MS = 5_000;

/** Decodes a JWT's `exp` claim without verifying the signature — good enough to decide whether
 * it is worth sending as-is or worth refreshing first; the server is the real authority. */
function isTokenExpired(token: string): boolean {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = (JSON.parse(json) as { exp?: number }).exp;
    return !exp || Date.now() >= exp * 1000 - EXPIRY_SKEW_MS;
  } catch {
    return true;
  }
}

/**
 * Real implementation of {@link INotificationHub}: `HubConnectionBuilder` with
 * `withAutomaticReconnect()`, `SelectBranch` invoked after `start()` and again on every
 * reconnect (the server forgets the branch on disconnect), and `NotificationCreated` relayed on
 * {@link notificationCreated$}.
 *
 * `accessTokenFactory` proactively refreshes an expired access token itself (via
 * {@link AuthService.refreshToken}) instead of just reading whatever is in `localStorage` —
 * without this, a negotiate call made right after the token expired kept failing with 401 in a
 * loop until some unrelated REST call happened to trigger the interceptor's own refresh first.
 */
@Injectable()
export class NotificationHubApiService implements INotificationHub, OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly authService = inject(AuthService);

  private connection: signalR.HubConnection | null = null;
  private selectedBranchId: number | null = null;
  private inFlightRefresh: Promise<unknown> | null = null;

  private readonly _notificationCreated$ = new Subject<NotificationCreatedEvent>();
  readonly notificationCreated$ = this._notificationCreated$.asObservable();

  connect(branchId: number | null): void {
    this.selectedBranchId = branchId;
    if (this.connection) return;

    const hubUrl = `${environment.apiUrl.replace(/\/api\/v1\/?$/, "")}${HUB_PATH}`;
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, { accessTokenFactory: () => this.getValidAccessToken() })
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

  /** Returns the stored access token, refreshing it first (once, shared across callers made
   * while a refresh is already in flight) when it is missing or expired. */
  private async getValidAccessToken(): Promise<string> {
    const current = localStorage.getItem(ACCESS_TOKEN_KEY) ?? "";
    if (current && !isTokenExpired(current)) return current;

    if (!this.inFlightRefresh) {
      this.inFlightRefresh = firstValueFrom(this.authService.refreshToken()).finally(() => {
        this.inFlightRefresh = null;
      });
    }
    await this.inFlightRefresh.catch(() => undefined);

    // Best-effort either way: if the refresh failed, the stale token still goes out and the
    // negotiate call will 401 again — the normal REST flow will eventually force a logout.
    return localStorage.getItem(ACCESS_TOKEN_KEY) ?? current;
  }
}
