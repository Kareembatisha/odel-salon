import { TestBed } from "@angular/core/testing";
import { ActivatedRouteSnapshot, RouterStateSnapshot } from "@angular/router";
import { firstValueFrom, isObservable, of } from "rxjs";
import { describe, expect, it } from "vitest";

import { HasUnsavedChanges, unsavedChangesGuard } from "./unsaved-changes.guard";

const ask = (page: HasUnsavedChanges) =>
  TestBed.runInInjectionContext(() =>
    unsavedChangesGuard(
      page,
      {} as ActivatedRouteSnapshot,
      {} as RouterStateSnapshot,
      {} as RouterStateSnapshot,
    ),
  );

describe("unsavedChangesGuard", () => {
  it("lets the user leave when the page says so", async () => {
    expect(await ask({ canLeave: () => true })).toBe(true);
  });

  it("keeps the user on the page when it says no", async () => {
    expect(await ask({ canLeave: () => false })).toBe(false);
  });

  it("waits for the page's answer when it asks the user (promise or observable)", async () => {
    expect(await ask({ canLeave: () => Promise.resolve(false) })).toBe(false);

    const result = ask({ canLeave: () => of(true) });
    expect(isObservable(result) ? await firstValueFrom(result) : result).toBe(true);
  });
});
