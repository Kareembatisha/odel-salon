import { TestBed } from "@angular/core/testing";
import { ActivatedRouteSnapshot, RouterStateSnapshot } from "@angular/router";
import { firstValueFrom, isObservable, of } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthService } from "../../modules/auth/service/auth.service";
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
  let signedIn: boolean;

  beforeEach(() => {
    signedIn = true;
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { isAuthenticated: () => signedIn } }],
    });
  });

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

  it("does not hold a signed-out user on the page, and does not ask them", async () => {
    signedIn = false;
    const canLeave = vi.fn(() => false);

    expect(await ask({ canLeave })).toBe(true);
    expect(canLeave).not.toHaveBeenCalled();
  });
});
