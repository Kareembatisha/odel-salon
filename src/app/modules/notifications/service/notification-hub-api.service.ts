import { Injectable, NgZone, OnDestroy, effect, inject, untracked } from "@angular/core";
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
/** Waits before the first retries; after these, one every {@link RETRY_EVERY_MS}, forever. */
const FIRST_RETRIES_MS = [0, 2_000, 10_000];
const RETRY_EVERY_MS = 30_000;

/** The wait before retry number `previousRetries + 1`. */
function retryDelay(previousRetries: number): number {
  return FIRST_RETRIES_MS[previousRetries] ?? RETRY_EVERY_MS;
}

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
 * It never gives up: a dropped connection and a failed first start are both retried until they
 * succeed (the SignalR default stops after four tries, about 40 seconds, and the alerts then stay
 * silent until the page is reloaded). Signing out closes the connection; signing back in reopens it.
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
  /** `connect` was asked for and `disconnect` hasn't been — survives a sign-out. */
  private wanted = false;
  private retryTimer?: ReturnType<typeof setTimeout>;

  private readonly _notificationCreated$ = new Subject<NotificationCreatedEvent>();
  readonly notificationCreated$ = this._notificationCreated$.asObservable();
  private readonly _reconnected$ = new Subject<void>();
  readonly reconnected$ = this._reconnected$.asObservable();

  constructor() {
    effect(() => {
      const signedIn = this.authService.isAuthenticated();
      untracked(() => {
        if (!signedIn) this.close();
        else if (this.wanted) this.open();
      });
    });
  }

  connect(branchId: number | null): void {
    this.selectedBranchId = branchId;
    this.wanted = true;
    this.open();
  }

  private open(): void {
    if (this.connection) return;

    const hubUrl = `${environment.apiUrl.replace(/\/api\/v1\/?$/, "")}${HUB_PATH}`;
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, { accessTokenFactory: () => this.getValidAccessToken() })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (context) => retryDelay(context.previousRetryCount),
      })
      // The default level prints "WebSocket connected to …?access_token=…" to the console.
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    connection.on("NotificationCreated", (event: NotificationCreatedEvent) => {
      this.zone.run(() => this._notificationCreated$.next(event));
    });

    // The server forgets the branch selection on disconnect — re-select after every reconnect.
    connection.onreconnected(() => {
      void connection.invoke("SelectBranch", this.selectedBranchId);
      this.zone.run(() => this._reconnected$.next());
    });

    this.connection = connection;
    this.start(connection, 0);
  }

  /** Automatic reconnect only covers a connection that once worked, so the first start retries here. */
  private start(connection: signalR.HubConnection, failures: number): void {
    connection.start().then(
      () => {
        void connection.invoke("SelectBranch", this.selectedBranchId);
        if (failures > 0) this.zone.run(() => this._reconnected$.next());
      },
      () => {
        if (this.connection !== connection) return; // closed while it was starting
        this.retryTimer = setTimeout(
          () => this.start(connection, failures + 1),
          retryDelay(failures),
        );
      },
    );
  }

  selectBranch(branchId: number | null): void {
    this.selectedBranchId = branchId;
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      void this.connection.invoke("SelectBranch", branchId);
    }
  }

  disconnect(): void {
    this.wanted = false;
    this.close();
  }

  private close(): void {
    clearTimeout(this.retryTimer);
    void this.connection?.stop();
    this.connection = null;
  }

  ngOnDestroy(): void {
    this.disconnect();
  }

  /** Returns the stored access token, refreshing it first when it is missing or expired.
   * `AuthService.refreshToken()` is itself shared/de-duplicated, so a refresh already in
   * flight because of some other caller (the error interceptor, RolesService…) is reused
   * here too instead of racing it with a second refresh call. */
  private async getValidAccessToken(): Promise<string> {
    const current = localStorage.getItem(ACCESS_TOKEN_KEY) ?? "";
    if (current && !isTokenExpired(current)) return current;

    await firstValueFrom(this.authService.refreshToken()).catch(() => undefined);

    // Best-effort either way: if the refresh failed, the stale token still goes out and the
    // negotiate call will 401 again — the normal REST flow will eventually force a logout.
    return localStorage.getItem(ACCESS_TOKEN_KEY) ?? current;
  }
}
