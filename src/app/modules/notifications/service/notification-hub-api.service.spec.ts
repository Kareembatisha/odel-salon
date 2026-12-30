import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import * as signalR from "@microsoft/signalr";
import { of } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthService } from "../../auth/service/auth.service";
import { NotificationHubApiService } from "./notification-hub-api.service";

describe("NotificationHubApiService", () => {
  const signedIn = signal(true);
  let connection: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    invoke: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
    onreconnected: ReturnType<typeof vi.fn>;
  };
  let reconnect: ReturnType<typeof vi.spyOn>;
  let hub: NotificationHubApiService;
  let comebacks: number;

  beforeEach(() => {
    vi.useFakeTimers();
    signedIn.set(true);
    connection = {
      start: vi.fn(() => Promise.resolve()),
      stop: vi.fn(() => Promise.resolve()),
      invoke: vi.fn(() => Promise.resolve()),
      on: vi.fn(),
      onreconnected: vi.fn(),
    };
    reconnect = vi.spyOn(signalR.HubConnectionBuilder.prototype, "withAutomaticReconnect");
    vi.spyOn(signalR.HubConnectionBuilder.prototype, "build").mockReturnValue(
      connection as unknown as signalR.HubConnection,
    );
    TestBed.configureTestingModule({
      providers: [
        NotificationHubApiService,
        {
          provide: AuthService,
          useValue: { isAuthenticated: signedIn, refreshToken: () => of(true) },
        },
      ],
    });
    hub = TestBed.inject(NotificationHubApiService);
    comebacks = 0;
    hub.reconnected$.subscribe(() => comebacks++);
    TestBed.tick();
  });

  afterEach(() => {
    hub.disconnect();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("keeps the access token out of the console (no info-level connection logs)", () => {
    const logging = vi.spyOn(signalR.HubConnectionBuilder.prototype, "configureLogging");

    hub.connect(1);

    expect(logging).toHaveBeenCalledWith(signalR.LogLevel.Warning);
  });

  it("never stops reconnecting a dropped connection", () => {
    hub.connect(1);
    const policy = reconnect.mock.calls[0][0] as signalR.IRetryPolicy;
    const delay = (previousRetryCount: number) =>
      policy.nextRetryDelayInMilliseconds({ previousRetryCount } as signalR.RetryContext);

    expect([0, 1, 2, 3, 500].map(delay)).toEqual([0, 2_000, 10_000, 30_000, 30_000]);
  });

  it("retries a first start that fails until it works, then asks for a catch-up", async () => {
    for (let i = 0; i < 5; i++)
      connection.start.mockImplementationOnce(() => Promise.reject(new Error()));

    hub.connect(1);
    await vi.advanceTimersByTimeAsync(120_000);

    expect(connection.start).toHaveBeenCalledTimes(6);
    expect(connection.invoke).toHaveBeenCalledWith("SelectBranch", 1);
    expect(comebacks).toBe(1);
  });

  it("stops retrying on sign-out and connects again on sign-in", async () => {
    connection.start.mockImplementation(() => Promise.reject(new Error()));
    hub.connect(1);
    await vi.advanceTimersByTimeAsync(0);

    signedIn.set(false);
    TestBed.tick();
    const tries = connection.start.mock.calls.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(connection.stop).toHaveBeenCalled();
    expect(connection.start).toHaveBeenCalledTimes(tries);

    connection.start.mockImplementation(() => Promise.resolve());
    signedIn.set(true);
    TestBed.tick();
    expect(connection.start).toHaveBeenCalledTimes(tries + 1);
  });
});
