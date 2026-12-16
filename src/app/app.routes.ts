import { Routes } from "@angular/router";

import { authMatchGuard, guestGuard } from "./core/guards/auth.guard";

export const routes: Routes = [
  // Auth shell (login, forgot password, OTP…) — only for signed-out visitors.
  {
    path: "",
    canActivate: [guestGuard],
    loadComponent: () => import("./layout/auth-layout/auth-layout").then((m) => m.AuthLayout),
    loadChildren: () => import("./modules/auth/auth.routes").then((m) => m.AUTH_ROUTES),
  },

  // Admin shell (sidebar + header) — requires a session. `canMatch` (not
  // `canActivate`) so an unauthenticated visitor never even downloads the
  // admin layout/routes chunk — see authMatchGuard's doc comment.
  {
    path: "main",
    canMatch: [authMatchGuard],
    loadComponent: () => import("./layout/main-layout/main-layout").then((m) => m.MainLayout),
    loadChildren: () => import("./modules/main.routes").then((m) => m.MAIN_ROUTES),
  },

  // "No access" (403) — also reachable from inside /main (see permission.guard.ts).
  {
    path: "no-access",
    loadComponent: () =>
      import("./modules/no-access/pages/no-access/no-access").then((m) => m.NoAccess),
  },

  // Wildcard — must be last.
  {
    path: "**",
    loadComponent: () =>
      import("./modules/not-found/pages/not-found/not-found").then((m) => m.NotFound),
  },
];
