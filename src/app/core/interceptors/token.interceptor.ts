import { HttpInterceptorFn, HttpRequest } from "@angular/common/http";

import { environment } from "@env/environment";

const TOKEN_KEY = "odl_access_token";

const PUBLIC_URL_SEGMENTS: string[] = [
  "/auth/login",
  "/auth/password/forgot",
  "/auth/password/verify",
  "/auth/password/reset",
  "/auth/refresh-token",
  // Public product-verification page (QR-code scan) — reachable by anyone,
  // logged in or not, so it must never carry the current user's token.
  "/products/public/",
];

function isPublicRequest(req: HttpRequest<unknown>): boolean {
  return PUBLIC_URL_SEGMENTS.some((segment) => req.url.includes(segment));
}

/**
 * True only for requests to this app's own backend. Without this check the
 * token was attached to *every* non-public request regardless of host —
 * including same-origin static assets (e.g. the i18n JSON files fetched by
 * TranslateHttpLoader) and, if any code ever calls HttpClient against a
 * third-party URL (a map, an image proxy, a webhook), that third party too.
 */
function isApiRequest(req: HttpRequest<unknown>): boolean {
  return req.url.startsWith(environment.apiUrl);
}

/**
 * tokenInterceptor
 * Attaches Bearer token to every non-public request to this app's API.
 */
export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req) || isPublicRequest(req)) return next(req);

  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return next(req);

  const authedReq = req.clone({
    setHeaders: { Authorization: `Bearer ${token}` },
  });

  return next(authedReq);
};
