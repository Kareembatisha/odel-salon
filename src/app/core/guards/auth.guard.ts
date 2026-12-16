import { inject } from "@angular/core";
import { CanActivateFn, CanMatchFn, Router, UrlSegment } from "@angular/router";

import { AuthService } from "../../modules/auth/service/auth.service";
import { sanitizeReturnUrl } from "../../modules/auth/utils/return-url.util";

/**
 * authGuard
 *
 * Blocks access to protected route trees (e.g. `/main`) unless
 * the user is authenticated. Redirects to the login page otherwise, keeping
 * the originally requested URL as a `returnUrl` query param so the login
 * flow can send the user back where they intended to go.
 *
 * Usage:
 *   { path: 'main', canActivate: [authGuard], ... }
 */
export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(["/login"], {
    queryParams: { returnUrl: state.url },
  });
};

/**
 * authMatchGuard
 *
 * Same check as authGuard, but as a `canMatch` guard: it runs *before* the
 * route's lazy chunk (the admin layout + MAIN_ROUTES config) is fetched, so
 * an unauthenticated visitor never downloads it at all. A `canActivate`
 * guard alone can't do this — Angular's router fetches the lazy chunk in
 * parallel with `canActivate` checks, so the bundle is downloaded either way
 * even though the component is never rendered.
 *
 * Usage:
 *   { path: 'main', canMatch: [authMatchGuard], ... }
 */
export const authMatchGuard: CanMatchFn = (_route, segments: UrlSegment[]) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  const returnUrl = "/" + segments.map((s) => s.path).join("/");
  return router.createUrlTree(["/login"], { queryParams: { returnUrl } });
};

/**
 * guestGuard
 *
 * Inverse of authGuard — keeps already-authenticated users out of the auth
 * pages (login, forgot-password, ...) by redirecting them straight to the
 * app. Optional to wire up, provided for completeness.
 *
 * Usage:
 *   { path: 'auth', canActivate: [guestGuard], ... }
 */
export const guestGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    return true;
  }

  // Already-authenticated user hitting e.g. /login?returnUrl=/main/bookings/123
  // directly (bookmark, shared link, session restored in a new tab) — honor
  // the same safe returnUrl the login page itself would have used, instead
  // of always dropping them at the generic default route.
  const url = new URL(state.url, "https://internal.invalid");
  const returnUrl = url.searchParams.get("returnUrl");

  return router.parseUrl(sanitizeReturnUrl(returnUrl));
};
