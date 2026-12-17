import { Provider } from "@angular/core";

import { environment } from "@env/environment";
import { BranchApiRepository } from "@modules/branches/repository/branch-api.repository";
import { BranchMockRepository } from "@modules/branches/repository/branch-mock.repository";
import { BRANCH_REPOSITORY } from "@modules/branches/repository/branch.repository";
import { ChairApiRepository } from "@modules/chairs/repository/chair-api.repository";
import { ChairMockRepository } from "@modules/chairs/repository/chair-mock.repository";
import { CHAIR_REPOSITORY } from "@modules/chairs/repository/chair.repository";
import { BarberApiRepository } from "@modules/barbers/repository/barber-api.repository";
import { BarberMockRepository } from "@modules/barbers/repository/barber-mock.repository";
import { BARBER_REPOSITORY } from "@modules/barbers/repository/barber.repository";
import { ServiceApiRepository } from "@modules/services/repository/service-api.repository";
import { ServiceMockRepository } from "@modules/services/repository/service-mock.repository";
import { SERVICE_REPOSITORY } from "@modules/services/repository/service.repository";
import { PackageApiRepository } from "@modules/packages/repository/package-api.repository";
import { PackageMockRepository } from "@modules/packages/repository/package-mock.repository";
import { PACKAGE_REPOSITORY } from "@modules/packages/repository/package.repository";
import { DashboardApiRepository } from "@modules/dashboard/repository/dashboard-api.repository";
import { DashboardMockRepository } from "@modules/dashboard/repository/dashboard-mock.repository";
import { DASHBOARD_REPOSITORY } from "@modules/dashboard/repository/dashboard.repository";
import { SupportApiRepository } from "@modules/support/repository/support-api.repository";
import { SupportMockRepository } from "@modules/support/repository/support-mock.repository";
import { SUPPORT_REPOSITORY } from "@modules/support/repository/support.repository";
import { ReportApiRepository } from "@modules/reports/repository/report-api.repository";
import { ReportMockRepository } from "@modules/reports/repository/report-mock.repository";
import { REPORT_REPOSITORY } from "@modules/reports/repository/report.repository";
import { ReviewApiRepository } from "@modules/reviews/repository/review-api.repository";
import { ReviewMockRepository } from "@modules/reviews/repository/review-mock.repository";
import { REVIEW_REPOSITORY } from "@modules/reviews/repository/review.repository";
import { CouponApiRepository } from "@modules/coupons/repository/coupon-api.repository";
import { CouponMockRepository } from "@modules/coupons/repository/coupon-mock.repository";
import { COUPON_REPOSITORY } from "@modules/coupons/repository/coupon.repository";
import { OfferApiRepository } from "@modules/offers/repository/offer-api.repository";
import { OfferMockRepository } from "@modules/offers/repository/offer-mock.repository";
import { OFFER_REPOSITORY } from "@modules/offers/repository/offer.repository";
import { BookingApiRepository } from "@modules/bookings/repository/booking-api.repository";
import { BookingMockRepository } from "@modules/bookings/repository/booking-mock.repository";
import { BOOKING_REPOSITORY } from "@modules/bookings/repository/booking.repository";
import { CustomerApiRepository } from "@modules/customers/repository/customer-api.repository";
import { CustomerMockRepository } from "@modules/customers/repository/customer-mock.repository";
import { CUSTOMER_REPOSITORY } from "@modules/customers/repository/customer.repository";
import { PaymentReviewApiRepository } from "@modules/payment-reviews/repository/payment-review-api.repository";
import { PaymentReviewMockRepository } from "@modules/payment-reviews/repository/payment-review-mock.repository";
import { PAYMENT_REVIEW_REPOSITORY } from "@modules/payment-reviews/repository/payment-review.repository";
import { CardRefundApiRepository } from "@modules/card-refunds/repository/card-refund-api.repository";
import { CardRefundMockRepository } from "@modules/card-refunds/repository/card-refund-mock.repository";
import { CARD_REFUND_REPOSITORY } from "@modules/card-refunds/repository/card-refund.repository";
import { NotificationApiRepository } from "@modules/notifications/repository/notification-api.repository";
import { NotificationMockRepository } from "@modules/notifications/repository/notification-mock.repository";
import { NOTIFICATION_REPOSITORY } from "@modules/notifications/repository/notification.repository";
import { NotificationHubApiService } from "@modules/notifications/service/notification-hub-api.service";
import { NotificationHubMockService } from "@modules/notifications/service/notification-hub-mock.service";
import { NOTIFICATION_HUB } from "@modules/notifications/service/notification-hub";
import { UserApiRepository } from "@modules/users/repository/user-api.repository";
import { UserMockRepository } from "@modules/users/repository/user-mock.repository";
import { USER_REPOSITORY } from "@modules/users/repository/user.repository";
import { RoleApiRepository } from "@modules/roles/repository/role-api.repository";
import { RoleMockRepository } from "@modules/roles/repository/role-mock.repository";
import { ROLE_REPOSITORY } from "@modules/roles/repository/role.repository";
import { ProfileApiRepository } from "@modules/profile-management/repository/profile-api.repository";
import { ProfileMockRepository } from "@modules/profile-management/repository/profile-mock.repository";
import { PROFILE_REPOSITORY } from "@modules/profile-management/repository/profile.repository";
import { SettingsApiRepository } from "@modules/settings/repository/settings-api.repository";
import { SettingsMockRepository } from "@modules/settings/repository/settings-mock.repository";
import { SETTINGS_REPOSITORY } from "@modules/settings/repository/settings.repository";
import { AuthApiRepository } from "@modules/auth/repository/auth-api.repository";
import { AuthMockRepository } from "@modules/auth/repository/auth-mock.repository";
import { AUTH_REPOSITORY } from "@modules/auth/repository/auth.repository";

/**
 * Repository providers for DEVELOPMENT and TESTS: `environment.useMock` picks the in-memory
 * mock or the real API.
 *
 * The production build replaces this file with `app.providers.prod.ts` (angular.json
 * `fileReplacements`), which does not import any mock code. Keep both files in sync:
 * every repository token appears in each.
 */
export const DATA_PROVIDERS: Provider[] = [
  {
    provide: BRANCH_REPOSITORY,
    useClass: environment.useMock ? BranchMockRepository : BranchApiRepository,
  },
  {
    provide: CHAIR_REPOSITORY,
    useClass: environment.useMock ? ChairMockRepository : ChairApiRepository,
  },
  {
    provide: BARBER_REPOSITORY,
    useClass: environment.useMock ? BarberMockRepository : BarberApiRepository,
  },
  {
    provide: SERVICE_REPOSITORY,
    useClass: environment.useMock ? ServiceMockRepository : ServiceApiRepository,
  },
  {
    provide: PACKAGE_REPOSITORY,
    useClass: environment.useMock ? PackageMockRepository : PackageApiRepository,
  },
  {
    provide: OFFER_REPOSITORY,
    useClass: environment.useMock ? OfferMockRepository : OfferApiRepository,
  },
  {
    provide: DASHBOARD_REPOSITORY,
    useClass: environment.useMock ? DashboardMockRepository : DashboardApiRepository,
  },
  {
    provide: SUPPORT_REPOSITORY,
    useClass: environment.useMock ? SupportMockRepository : SupportApiRepository,
  },
  {
    provide: REPORT_REPOSITORY,
    useClass: environment.useMock ? ReportMockRepository : ReportApiRepository,
  },
  {
    provide: REVIEW_REPOSITORY,
    useClass: environment.useMock ? ReviewMockRepository : ReviewApiRepository,
  },
  {
    provide: COUPON_REPOSITORY,
    useClass: environment.useMock ? CouponMockRepository : CouponApiRepository,
  },
  {
    provide: BOOKING_REPOSITORY,
    useClass: environment.useMock ? BookingMockRepository : BookingApiRepository,
  },
  {
    provide: CUSTOMER_REPOSITORY,
    useClass: environment.useMock ? CustomerMockRepository : CustomerApiRepository,
  },
  {
    provide: PAYMENT_REVIEW_REPOSITORY,
    useClass: environment.useMock ? PaymentReviewMockRepository : PaymentReviewApiRepository,
  },
  {
    provide: CARD_REFUND_REPOSITORY,
    useClass: environment.useMock ? CardRefundMockRepository : CardRefundApiRepository,
  },
  {
    provide: NOTIFICATION_REPOSITORY,
    useClass: environment.useMock ? NotificationMockRepository : NotificationApiRepository,
  },
  {
    provide: NOTIFICATION_HUB,
    useClass: environment.useMock ? NotificationHubMockService : NotificationHubApiService,
  },
  {
    provide: USER_REPOSITORY,
    useClass: environment.useMock ? UserMockRepository : UserApiRepository,
  },
  {
    provide: ROLE_REPOSITORY,
    useClass: environment.useMock ? RoleMockRepository : RoleApiRepository,
  },
  {
    provide: PROFILE_REPOSITORY,
    useClass: environment.useMock ? ProfileMockRepository : ProfileApiRepository,
  },
  {
    provide: SETTINGS_REPOSITORY,
    useClass: environment.useMock ? SettingsMockRepository : SettingsApiRepository,
  },
  {
    provide: AUTH_REPOSITORY,
    useClass: environment.useMock ? AuthMockRepository : AuthApiRepository,
  },
];
