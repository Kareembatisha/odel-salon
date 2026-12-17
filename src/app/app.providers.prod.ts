import { Provider } from "@angular/core";

import { BranchApiRepository } from "@modules/branches/repository/branch-api.repository";
import { BRANCH_REPOSITORY } from "@modules/branches/repository/branch.repository";
import { ChairApiRepository } from "@modules/chairs/repository/chair-api.repository";
import { CHAIR_REPOSITORY } from "@modules/chairs/repository/chair.repository";
import { BarberApiRepository } from "@modules/barbers/repository/barber-api.repository";
import { BARBER_REPOSITORY } from "@modules/barbers/repository/barber.repository";
import { ServiceApiRepository } from "@modules/services/repository/service-api.repository";
import { SERVICE_REPOSITORY } from "@modules/services/repository/service.repository";
import { PackageApiRepository } from "@modules/packages/repository/package-api.repository";
import { PACKAGE_REPOSITORY } from "@modules/packages/repository/package.repository";
import { DashboardApiRepository } from "@modules/dashboard/repository/dashboard-api.repository";
import { DASHBOARD_REPOSITORY } from "@modules/dashboard/repository/dashboard.repository";
import { SupportApiRepository } from "@modules/support/repository/support-api.repository";
import { SUPPORT_REPOSITORY } from "@modules/support/repository/support.repository";
import { ReportApiRepository } from "@modules/reports/repository/report-api.repository";
import { REPORT_REPOSITORY } from "@modules/reports/repository/report.repository";
import { ReviewApiRepository } from "@modules/reviews/repository/review-api.repository";
import { REVIEW_REPOSITORY } from "@modules/reviews/repository/review.repository";
import { CouponApiRepository } from "@modules/coupons/repository/coupon-api.repository";
import { COUPON_REPOSITORY } from "@modules/coupons/repository/coupon.repository";
import { OfferApiRepository } from "@modules/offers/repository/offer-api.repository";
import { OFFER_REPOSITORY } from "@modules/offers/repository/offer.repository";
import { BookingApiRepository } from "@modules/bookings/repository/booking-api.repository";
import { BOOKING_REPOSITORY } from "@modules/bookings/repository/booking.repository";
import { CustomerApiRepository } from "@modules/customers/repository/customer-api.repository";
import { CUSTOMER_REPOSITORY } from "@modules/customers/repository/customer.repository";
import { PaymentReviewApiRepository } from "@modules/payment-reviews/repository/payment-review-api.repository";
import { PAYMENT_REVIEW_REPOSITORY } from "@modules/payment-reviews/repository/payment-review.repository";
import { CardRefundApiRepository } from "@modules/card-refunds/repository/card-refund-api.repository";
import { CARD_REFUND_REPOSITORY } from "@modules/card-refunds/repository/card-refund.repository";
import { NotificationApiRepository } from "@modules/notifications/repository/notification-api.repository";
import { NOTIFICATION_REPOSITORY } from "@modules/notifications/repository/notification.repository";
import { NotificationHubApiService } from "@modules/notifications/service/notification-hub-api.service";
import { NOTIFICATION_HUB } from "@modules/notifications/service/notification-hub";
import { UserApiRepository } from "@modules/users/repository/user-api.repository";
import { USER_REPOSITORY } from "@modules/users/repository/user.repository";
import { RoleApiRepository } from "@modules/roles/repository/role-api.repository";
import { ROLE_REPOSITORY } from "@modules/roles/repository/role.repository";
import { ProfileApiRepository } from "@modules/profile-management/repository/profile-api.repository";
import { PROFILE_REPOSITORY } from "@modules/profile-management/repository/profile.repository";
import { SettingsApiRepository } from "@modules/settings/repository/settings-api.repository";
import { SETTINGS_REPOSITORY } from "@modules/settings/repository/settings.repository";
import { AuthApiRepository } from "@modules/auth/repository/auth-api.repository";
import { AUTH_REPOSITORY } from "@modules/auth/repository/auth.repository";

/**
 * Repository providers for PRODUCTION builds — API implementations only.
 *
 * Swapped in for `app.providers.ts` by the `production` and `production-brand-template`
 * configurations (angular.json `fileReplacements`). It must never import a `*-mock.repository`
 * or anything under `core/mock`: `npm run check:prod-bundle` fails the build check if mock code
 * reaches the bundle.
 */
export const DATA_PROVIDERS: Provider[] = [
  { provide: BRANCH_REPOSITORY, useClass: BranchApiRepository },
  { provide: CHAIR_REPOSITORY, useClass: ChairApiRepository },
  { provide: BARBER_REPOSITORY, useClass: BarberApiRepository },
  { provide: SERVICE_REPOSITORY, useClass: ServiceApiRepository },
  { provide: PACKAGE_REPOSITORY, useClass: PackageApiRepository },
  { provide: OFFER_REPOSITORY, useClass: OfferApiRepository },
  { provide: DASHBOARD_REPOSITORY, useClass: DashboardApiRepository },
  { provide: SUPPORT_REPOSITORY, useClass: SupportApiRepository },
  { provide: REPORT_REPOSITORY, useClass: ReportApiRepository },
  { provide: REVIEW_REPOSITORY, useClass: ReviewApiRepository },
  { provide: COUPON_REPOSITORY, useClass: CouponApiRepository },
  { provide: BOOKING_REPOSITORY, useClass: BookingApiRepository },
  { provide: CUSTOMER_REPOSITORY, useClass: CustomerApiRepository },
  { provide: PAYMENT_REVIEW_REPOSITORY, useClass: PaymentReviewApiRepository },
  { provide: CARD_REFUND_REPOSITORY, useClass: CardRefundApiRepository },
  { provide: NOTIFICATION_REPOSITORY, useClass: NotificationApiRepository },
  { provide: NOTIFICATION_HUB, useClass: NotificationHubApiService },
  { provide: USER_REPOSITORY, useClass: UserApiRepository },
  { provide: ROLE_REPOSITORY, useClass: RoleApiRepository },
  { provide: PROFILE_REPOSITORY, useClass: ProfileApiRepository },
  { provide: SETTINGS_REPOSITORY, useClass: SettingsApiRepository },
  { provide: AUTH_REPOSITORY, useClass: AuthApiRepository },
];
