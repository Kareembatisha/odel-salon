import { PERMISSIONS, Permission } from "@core/auth/permissions";
import { environment } from "@env/environment";

export interface NavItem {
  id: string;
  /** Translation key. */
  labelKey: string;
  /** PrimeIcons class. */
  icon: string;
  route?: string;
  /** The sidebar badge this item carries (a field of `GET /overview/counters`). */
  counter?:
    | "todayBookingsCount"
    | "paymentReviewsCount"
    | "lowRatingsCount"
    | "cardRefundIssuesCount";
  /**
   * The permission that already guards this item's route (see modules/main.routes.ts).
   * The sidebar hides items the user can't open; the route guard stays the real boundary.
   */
  permission?: Permission;
  children?: NavItem[];
}

export interface NavSection {
  id: string;
  /** Translation key for the section label (omit for an unlabeled section). */
  labelKey?: string;
  items: NavItem[];
  /** Pinned to the bottom of the sidebar. */
  pinnedBottom?: boolean;
}

/**
 * Sidebar structure. Only sections that exist are listed — add an item here
 * in the same change that adds its route (modules/main.routes.ts).
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    id: "overview",
    items: [
      {
        id: "overview",
        labelKey: "LAYOUT.NAV.OVERVIEW",
        icon: "pi pi-th-large",
        route: "/main/overview",
        permission: PERMISSIONS.Overview.View,
      },
    ],
  },
  {
    id: "access",
    labelKey: "LAYOUT.SECTIONS.ACCESS",
    items: [
      {
        id: "users",
        labelKey: "LAYOUT.NAV.USERS",
        icon: "pi pi-users",
        route: "/main/users",
        permission: PERMISSIONS.User.View,
      },
      {
        id: "roles",
        labelKey: "LAYOUT.NAV.ROLES_PERMISSIONS",
        icon: "pi pi-shield",
        route: "/main/roles",
        permission: PERMISSIONS.Role.View,
      },
    ],
  },
  {
    id: "salon",
    labelKey: "LAYOUT.SECTIONS.SALON",
    items: [
      {
        id: "branches",
        labelKey: "LAYOUT.NAV.BRANCHES",
        icon: "pi pi-building",
        route: "/main/branches",
        permission: PERMISSIONS.Branch.View,
      },
      {
        id: "chairs",
        labelKey: "LAYOUT.NAV.CHAIRS",
        icon: "pi pi-stop",
        route: "/main/chairs",
        permission: PERMISSIONS.Chair.View,
      },
      {
        id: "barbers",
        labelKey: "LAYOUT.NAV.BARBERS",
        icon: "pi pi-id-card",
        route: "/main/barbers",
        permission: PERMISSIONS.Barber.View,
      },
      {
        id: "barber-attendance",
        labelKey: "LAYOUT.NAV.BARBER_ATTENDANCE",
        icon: "pi pi-check-square",
        route: "/main/barbers/attendance",
        permission: PERMISSIONS.Barber.Attendance,
      },
      {
        id: "services",
        labelKey: "LAYOUT.NAV.SERVICES",
        icon: "pi pi-list",
        route: "/main/services",
        permission: PERMISSIONS.Service.View,
      },
      {
        id: "packages",
        labelKey: "LAYOUT.NAV.PACKAGES",
        icon: "pi pi-box",
        route: "/main/packages",
        permission: PERMISSIONS.Package.View,
      },
      {
        id: "offers",
        labelKey: "LAYOUT.NAV.OFFERS",
        icon: "pi pi-percentage",
        route: "/main/offers",
        permission: PERMISSIONS.Offer.View,
      },
      {
        id: "coupons",
        labelKey: "LAYOUT.NAV.COUPONS",
        icon: "pi pi-ticket",
        route: "/main/coupons",
        permission: PERMISSIONS.Coupon.View,
      },
    ],
  },
  {
    id: "bookings",
    labelKey: "LAYOUT.SECTIONS.BOOKINGS",
    items: [
      {
        id: "bookings",
        labelKey: "LAYOUT.NAV.BOOKINGS",
        icon: "pi pi-calendar",
        route: "/main/bookings",
        counter: "todayBookingsCount",
        permission: PERMISSIONS.Booking.View,
      },
      {
        id: "payment-reviews",
        labelKey: "LAYOUT.NAV.PAYMENT_REVIEWS",
        icon: "pi pi-credit-card",
        route: "/main/bookings/payment-reviews",
        counter: "paymentReviewsCount",
        permission: PERMISSIONS.Booking.View,
      },
      {
        id: "card-refunds",
        labelKey: "LAYOUT.NAV.CARD_REFUNDS",
        icon: "pi pi-sync",
        route: "/main/bookings/card-refunds",
        counter: "cardRefundIssuesCount",
        permission: PERMISSIONS.Booking.View,
      },
      {
        id: "reviews",
        labelKey: "LAYOUT.NAV.REVIEWS",
        icon: "pi pi-star",
        route: "/main/reviews",
        counter: "lowRatingsCount",
        permission: PERMISSIONS.Review.View,
      },
      {
        id: "customers",
        labelKey: "LAYOUT.NAV.CUSTOMERS",
        icon: "pi pi-users",
        route: "/main/customers",
        permission: PERMISSIONS.Customer.View,
      },
    ],
  },
  {
    id: "reports",
    items: [
      {
        id: "reports",
        labelKey: "LAYOUT.NAV.REPORTS",
        icon: "pi pi-chart-bar",
        route: "/main/reports",
        permission: PERMISSIONS.Report.View,
      },
    ],
  },
  {
    id: "support",
    labelKey: "LAYOUT.SECTIONS.SUPPORT",
    items: [
      {
        id: "support-messages",
        labelKey: "LAYOUT.NAV.SUPPORT_MESSAGES",
        icon: "pi pi-inbox",
        route: "/main/support/messages",
        permission: PERMISSIONS.SupportMessage.View,
      },
      {
        id: "support-contact",
        labelKey: "LAYOUT.NAV.SUPPORT_CONTACT",
        icon: "pi pi-info-circle",
        route: "/main/support/contact",
        permission: PERMISSIONS.Setting.View,
      },
    ],
  },
  {
    id: "settings",
    items: [
      {
        id: "settings",
        labelKey: "LAYOUT.NAV.SETTINGS",
        icon: "pi pi-cog",
        route: "/main/settings",
        permission: PERMISSIONS.Setting.View,
      },
    ],
  },
  // Developer reference — never shipped to production (environment.showDesignSystem = false).
  ...(environment.showDesignSystem
    ? [
        {
          id: "developer",
          labelKey: "LAYOUT.SECTIONS.DEVELOPER",
          pinnedBottom: true,
          items: [
            {
              id: "design-system",
              labelKey: "LAYOUT.NAV.DESIGN_SYSTEM",
              icon: "pi pi-palette",
              route: "/main/design-system",
            },
          ],
        } satisfies NavSection,
      ]
    : []),
];
