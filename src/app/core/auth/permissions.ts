/**
 * Permission catalog — the single list of `Resource.Action` strings the
 * dashboard understands. The backend returns the user's granted subset at
 * login/refresh (see AuthService.permissions); routes (`permissionGuard`) and
 * the sidebar both check against these.
 *
 * Add a resource here first, then use PERMISSIONS.<Resource>.<Action> in
 * routes and nav config — never a raw string.
 *
 * Kept in sync with the backend-approved permission list (confirmed
 * 2026-12). `Session`, `Availability` and `Points` were removed: the
 * backend never issues them and nothing in this app checked them. `Booking`
 * has no `Cancel` action on the backend — the Cancel button is correctly
 * gated by `Booking.Manage` in booking-details.ts. `Report` has no `Export`
 * action on the backend.
 */
const SPEC = {
  Overview: ["View"],
  Booking: ["View", "Review", "Manage"],
  Customer: ["View"],
  Branch: ["View", "Create", "Edit", "Delete"],
  Service: ["View", "Create", "Edit", "Delete"],
  Package: ["View", "Create", "Edit", "Delete"],
  Barber: ["View", "Create", "Edit", "Delete", "Attendance"],
  Chair: ["View", "Create", "Edit", "ToggleStatus", "Delete"],
  Offer: ["View", "Create", "Edit", "Delete"],
  Coupon: ["View", "Create", "Edit", "Delete"],
  Review: ["View", "Edit"],
  Report: ["View"],
  Setting: ["View", "Edit"],
  SupportMessage: ["View", "Edit", "Delete"],
  User: ["View", "Create", "Edit", "Delete"],
  Role: ["View", "Create", "Edit", "Delete"],
} as const;

type Spec = typeof SPEC;

export type Permission = {
  [R in keyof Spec]: `${R}.${Spec[R][number]}`;
}[keyof Spec];

type PermissionMap = {
  [R in keyof Spec]: { [A in Spec[R][number]]: `${R}.${A}` };
};

export const PERMISSIONS = Object.fromEntries(
  (Object.keys(SPEC) as (keyof Spec)[]).map((resource) => [
    resource,
    Object.fromEntries(SPEC[resource].map((action) => [action, `${resource}.${action}`])),
  ]),
) as unknown as PermissionMap;

export const ALL_PERMISSIONS: Permission[] = (Object.keys(SPEC) as (keyof Spec)[]).flatMap(
  (resource) => SPEC[resource].map((action) => `${resource}.${action}` as Permission),
);

/** Catalog as `[{ module, actions }]` — used by mock data and to label permission matrices. */
export const PERMISSION_MODULES: ReadonlyArray<{ module: string; actions: readonly string[] }> = (
  Object.keys(SPEC) as (keyof Spec)[]
).map((module) => ({ module, actions: SPEC[module] }));
