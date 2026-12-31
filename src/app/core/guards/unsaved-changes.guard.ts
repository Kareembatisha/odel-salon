import { inject } from "@angular/core";
import { CanDeactivateFn } from "@angular/router";
import { Observable } from "rxjs";

import { AuthService } from "../../modules/auth/service/auth.service";

/** A page that can hold edits the user hasn't saved. */
export interface HasUnsavedChanges {
  /**
   * Asked before leaving the route: `true` to leave, `false` to stay. A page with nothing unsaved
   * answers `true` at once; otherwise it asks the user (a dialog) and answers when they have chosen.
   */
  canLeave(): boolean | Promise<boolean> | Observable<boolean>;
}

/**
 * unsavedChangesGuard — keeps a page from being left by accident.
 *
 *   { path: "settings", canDeactivate: [unsavedChangesGuard], loadComponent: … }
 *
 * The page decides (it owns the edits and the dialog); the guard only asks. Closing or reloading the
 * tab is not a route change — the page covers that with the browser's own `beforeunload` warning.
 *
 * A session that has ended is not held back: the edits can no longer be saved, and staying would
 * leave the page on screen with no user and no menu.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !inject(AuthService).isAuthenticated() || component.canLeave();
