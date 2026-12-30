import { Routes } from "@angular/router";

import { environment } from "@env/environment";
import { permissionGuard } from "@core/guards/permission.guard";
import { unsavedChangesGuard } from "@core/guards/unsaved-changes.guard";
import { homeRedirectGuard } from "./home-redirect.guard";
import { PERMISSIONS } from "@core/auth/permissions";

/**
 * Every route under /main. Add a feature here together with its sidebar item
 * (layout/main-layout/nav.config.ts) and its permission (core/auth/permissions.ts).
 */
export const MAIN_ROUTES: Routes = [
  // `/main` has no page of its own: it sends the user to the first section they can open
  // (the Overview, when they may see it).
  {
    path: "",
    pathMatch: "full",
    canActivate: [homeRedirectGuard],
    children: [],
  },

  {
    path: "overview",
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.Overview.View, breadcrumb: "LAYOUT.NAV.OVERVIEW" },
    loadComponent: () => import("./dashboard/pages/overview/overview").then((m) => m.Overview),
  },

  // ── Access control ───────────────────────────────────
  {
    path: "users",
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.User.View, breadcrumb: "LAYOUT.NAV.USERS" },
    loadComponent: () => import("./users/pages/users-list/users-list").then((m) => m.UsersList),
  },
  {
    path: "roles",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Role.View,
      breadcrumb: "LAYOUT.NAV.ROLES_PERMISSIONS",
    },
    loadComponent: () => import("./roles/pages/roles-list/roles-list").then((m) => m.RolesList),
  },
  {
    path: "roles/:id",
    canActivate: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PERMISSIONS.Role.View,
      breadcrumb: ["LAYOUT.NAV.ROLES_PERMISSIONS", "ROLES.DETAILS.BREADCRUMB"],
    },
    loadComponent: () =>
      import("./roles/pages/role-details/role-details").then((m) => m.RoleDetails),
  },

  // ── Salon ────────────────────────────────────────────
  {
    path: "branches",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Branch.View,
      breadcrumb: "LAYOUT.NAV.BRANCHES",
    },
    loadComponent: () =>
      import("./branches/pages/branches-list/branches-list").then((m) => m.BranchesList),
  },

  {
    path: "branches/new",
    canActivate: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PERMISSIONS.Branch.Create,
      breadcrumb: "BRANCHES.FORM.CREATE_TITLE",
    },
    loadComponent: () =>
      import("./branches/pages/branches-form/branches-form").then((m) => m.BranchesForm),
  },
  {
    path: "branches/:id/edit",
    canActivate: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PERMISSIONS.Branch.Edit,
      breadcrumb: "BRANCHES.FORM.EDIT_TITLE",
    },
    loadComponent: () =>
      import("./branches/pages/branches-form/branches-form").then((m) => m.BranchesForm),
  },

  {
    path: "branches/:id",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Branch.View,
      breadcrumb: ["LAYOUT.NAV.BRANCHES", "BRANCHES.DETAILS.BREADCRUMB"],
    },
    loadComponent: () =>
      import("./branches/pages/branch-details/branch-details").then((m) => m.BranchDetails),
  },

  {
    path: "chairs",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Chair.View,
      breadcrumb: "LAYOUT.NAV.CHAIRS",
    },
    loadComponent: () => import("./chairs/pages/chairs-list/chairs-list").then((m) => m.ChairsList),
  },

  {
    path: "barbers",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Barber.View,
      breadcrumb: "LAYOUT.NAV.BARBERS",
    },
    loadComponent: () =>
      import("./barbers/pages/barbers-list/barbers-list").then((m) => m.BarbersList),
  },

  {
    path: "barbers/schedule",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Barber.Schedule,
      breadcrumb: ["LAYOUT.NAV.BARBERS", "BARBERS.SCHEDULE.BREADCRUMB"],
    },
    loadComponent: () =>
      import("./barbers/pages/barbers-schedule/barbers-schedule").then((m) => m.BarbersSchedule),
  },

  // Old bookmarks of the daily attendance sheet.
  { path: "barbers/attendance", redirectTo: "barbers/schedule" },

  {
    path: "services",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Service.View,
      breadcrumb: "LAYOUT.NAV.SERVICES",
    },
    loadComponent: () =>
      import("./services/pages/services-list/services-list").then((m) => m.ServicesList),
  },

  {
    path: "packages",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Package.View,
      breadcrumb: "LAYOUT.NAV.PACKAGES",
    },
    loadComponent: () =>
      import("./packages/pages/packages-list/packages-list").then((m) => m.PackagesList),
  },

  {
    path: "offers",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Offer.View,
      breadcrumb: "LAYOUT.NAV.OFFERS",
    },
    loadComponent: () => import("./offers/pages/offers-list/offers-list").then((m) => m.OffersList),
  },
  {
    path: "bookings",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Booking.View,
      breadcrumb: "LAYOUT.NAV.BOOKINGS",
    },
    loadComponent: () =>
      import("./bookings/pages/bookings-list/bookings-list").then((m) => m.BookingsList),
  },
  {
    path: "reports",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Report.View,
      breadcrumb: "LAYOUT.NAV.REPORTS",
    },
    loadComponent: () => import("./reports/pages/reports/reports").then((m) => m.ReportsPage),
  },
  {
    path: "reviews",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Review.View,
      breadcrumb: "LAYOUT.NAV.REVIEWS",
    },
    loadComponent: () =>
      import("./reviews/pages/reviews-list/reviews-list").then((m) => m.ReviewsList),
  },
  // The payment-review queue is gone (online payments confirm the booking by themselves): an old
  // bookmark lands on the bookings list. Declared BEFORE `bookings/:id`, or `:id` would swallow it.
  { path: "bookings/payment-reviews", redirectTo: "bookings", pathMatch: "full" },
  // Declared BEFORE `bookings/:id`, or `:id` would swallow "card-refunds".
  {
    path: "bookings/card-refunds",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Booking.View,
      breadcrumb: ["LAYOUT.NAV.BOOKINGS", "CARD_REFUNDS.BREADCRUMB"],
    },
    loadComponent: () =>
      import("./card-refunds/pages/card-refunds/card-refunds").then((m) => m.CardRefundsPage),
  },
  {
    path: "bookings/:id",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Booking.View,
      breadcrumb: ["LAYOUT.NAV.BOOKINGS", "BOOKINGS.DETAILS.BREADCRUMB"],
    },
    loadComponent: () =>
      import("./bookings/pages/booking-details/booking-details").then((m) => m.BookingDetailsPage),
  },
  {
    path: "settings",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Setting.View,
      breadcrumb: "LAYOUT.NAV.SETTINGS",
    },
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import("./settings/pages/settings/settings").then((m) => m.SettingsPage),
  },
  {
    path: "support/messages",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.SupportMessage.View,
      breadcrumb: "LAYOUT.NAV.SUPPORT_MESSAGES",
    },
    loadComponent: () =>
      import("./support/pages/support-messages/support-messages").then((m) => m.SupportMessages),
  },
  {
    path: "support/contact",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Setting.View,
      breadcrumb: "LAYOUT.NAV.SUPPORT_CONTACT",
    },
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import("./support/pages/support-contact/support-contact").then((m) => m.SupportContact),
  },
  {
    path: "customers",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Customer.View,
      breadcrumb: "LAYOUT.NAV.CUSTOMERS",
    },
    loadComponent: () =>
      import("./customers/pages/customers-list/customers-list").then((m) => m.CustomersList),
  },
  {
    path: "customers/:id",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Customer.View,
      breadcrumb: ["LAYOUT.NAV.CUSTOMERS", "CUSTOMERS.PROFILE.BREADCRUMB"],
    },
    loadComponent: () =>
      import("./customers/pages/customer-profile/customer-profile").then(
        (m) => m.CustomerProfilePage,
      ),
  },

  {
    path: "coupons",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Coupon.View,
      breadcrumb: "LAYOUT.NAV.COUPONS",
    },
    loadComponent: () =>
      import("./coupons/pages/coupons-list/coupons-list").then((m) => m.CouponsList),
  },
  {
    path: "coupons/new",
    canDeactivate: [unsavedChangesGuard],
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Coupon.Create,
      breadcrumb: ["LAYOUT.NAV.COUPONS", "COUPONS.FORM.CREATE_TITLE"],
    },
    loadComponent: () =>
      import("./coupons/pages/coupon-form/coupon-form").then((m) => m.CouponForm),
  },
  {
    path: "coupons/:id/edit",
    canDeactivate: [unsavedChangesGuard],
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Coupon.Edit,
      breadcrumb: ["LAYOUT.NAV.COUPONS", "COUPONS.FORM.EDIT_TITLE"],
    },
    loadComponent: () =>
      import("./coupons/pages/coupon-form/coupon-form").then((m) => m.CouponForm),
  },
  {
    path: "coupons/:id",
    canActivate: [permissionGuard],
    data: {
      permission: PERMISSIONS.Coupon.View,
      breadcrumb: ["LAYOUT.NAV.COUPONS", "COUPONS.DETAILS.BREADCRUMB"],
    },
    loadComponent: () =>
      import("./coupons/pages/coupon-details/coupon-details").then((m) => m.CouponDetailsPage),
  },
  {
    path: "services/new",
    canActivate: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PERMISSIONS.Service.Create,
      breadcrumb: ["LAYOUT.NAV.SERVICES", "SERVICES.FORM.CREATE_TITLE"],
    },
    loadComponent: () =>
      import("./services/pages/services-form/services-form").then((m) => m.ServicesForm),
  },
  {
    path: "services/:id/edit",
    canActivate: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PERMISSIONS.Service.Edit,
      breadcrumb: ["LAYOUT.NAV.SERVICES", "SERVICES.FORM.EDIT_TITLE"],
    },
    loadComponent: () =>
      import("./services/pages/services-form/services-form").then((m) => m.ServicesForm),
  },

  // ── Account ──────────────────────────────────────────
  {
    path: "profile",
    canDeactivate: [unsavedChangesGuard],
    data: { breadcrumb: "LAYOUT.PROFILE" },
    loadComponent: () =>
      import("./profile-management/pages/profile-view/profile-view").then((m) => m.ProfileView),
  },

  // Dev-only reference of the design system (hidden from production builds)
  ...(environment.showDesignSystem
    ? [
        {
          path: "design-system",
          data: { breadcrumb: "LAYOUT.NAV.DESIGN_SYSTEM" },
          loadComponent: () =>
            import("./design-system/pages/design-system/design-system").then((m) => m.DesignSystem),
        },
      ]
    : []),

  // 403 inside the shell (target of permissionGuard)
  {
    path: "no-access",
    data: { breadcrumb: "NO_ACCESS.TITLE" },
    loadComponent: () => import("./no-access/pages/no-access/no-access").then((m) => m.NoAccess),
  },

  // Unknown URL under /main
  {
    path: "**",
    data: { breadcrumb: "NOT_FOUND.TITLE", inShell: true },
    loadComponent: () => import("./not-found/pages/not-found/not-found").then((m) => m.NotFound),
  },
];
