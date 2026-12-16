import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RouteLoadingService } from "./route-loading.service";

describe("RouteLoadingService", () => {
  let service: RouteLoadingService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = new RouteLoadingService();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not show the bar for a fast navigation", () => {
    service.start();
    vi.advanceTimersByTime(RouteLoadingService.SHOW_DELAY_MS - 20);
    service.finish();
    vi.advanceTimersByTime(1000);
    expect(service.isLoading()).toBe(false);
    expect(service.progress()).toBe(0);
  });

  it("shows the bar once the navigation is slow, then completes and hides it", () => {
    service.start();
    vi.advanceTimersByTime(RouteLoadingService.SHOW_DELAY_MS + 1);
    expect(service.isLoading()).toBe(true);

    service.finish();
    expect(service.progress()).toBe(100);
    vi.advanceTimersByTime(RouteLoadingService.HIDE_DELAY_MS);
    expect(service.isLoading()).toBe(false);
    expect(service.progress()).toBe(0);
  });

  it("a new navigation cancels the pending hide of the previous one", () => {
    service.start();
    vi.advanceTimersByTime(RouteLoadingService.SHOW_DELAY_MS + 1);
    service.finish();
    service.start();
    vi.advanceTimersByTime(
      RouteLoadingService.HIDE_DELAY_MS + RouteLoadingService.SHOW_DELAY_MS + 1,
    );
    expect(service.isLoading()).toBe(true);
  });
});
