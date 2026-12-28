import { Router } from "@angular/router";

/**
 * Is the navigation now in progress coming from a URL matching `from`? Read it while the page is
 * being created: the navigation is over by the first render.
 */
export function cameFrom(router: Router, from: RegExp): boolean {
  const url = router.currentNavigation?.()?.previousNavigation?.finalUrl?.toString() ?? "";
  return from.test(url);
}
