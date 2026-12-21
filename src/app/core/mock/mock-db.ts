import { SupportInfo, SupportMessage } from "../../modules/support/model/support.model";
import { buildSupportInfoSeed, buildSupportMessageSeed } from "./mock-support";
import { Injectable } from "@angular/core";

import { ALL_PERMISSIONS } from "../auth/permissions";
import {
  BranchDetails,
  BranchListItem,
  BranchWorkingHour,
} from "@modules/branches/model/branch.model";
import { DiscountType } from "@modules/coupons/model/coupon.model";
import { ChairDetails, ChairType } from "@modules/chairs/model/chair.model";
import { BarberDetails } from "@modules/barbers/model/barber.model";
import {
  BookingCancellation,
  BookingCardPayment,
  BookingRefund,
  BookingStatus,
  BookingType,
  PaymentMethod,
} from "@modules/bookings/model/booking.model";
import { SettingsData, SettingsPolicies } from "@modules/settings/model/settings.model";
import {
  NotificationState,
  NotificationType,
} from "@modules/notifications/model/notification.model";
import { buildCouponSeed } from "./mock-coupons";
import { buildReviewSeed } from "./mock-reviews";
import { buildNotificationSeed } from "./mock-notifications";
import { buildPoliciesSeed, buildSettingsSeed } from "./mock-settings";
import { buildMockBookingSeed, settleBookings, upcomingBookingsCount } from "./mock-bookings";
import { ServiceBranchPayload } from "@modules/services/model/service.model";
import { addDays, cairoToday } from "@shared/utils/salon-date.util";
import type { ReviewReportReason } from "@modules/reviews/model/review.model";

// ============================================================
// Types
// ============================================================

/** A role that can be assigned to a user. */
export interface MockRole {
  id: number;
  name: string;
  permissions: string[];
}

/** A user stored in the mock database. */
export interface MockUser {
  id: number;
  fullName: string;
  email: string;
  countryCode: string;
  phoneNumber: string;
  roleId: number;
  status: boolean;
  imageUrl: string | null;
}

/**
 * A branch combines the summary shape returned by list endpoints
 * ({@link BranchListItem}) with the extra fields exposed by detail
 * endpoints ({@link BranchDetails}, minus the duplicated `id`).
 */
export type MockBranch = BranchListItem & Omit<BranchDetails, "id">;

/** A chair stored in the mock database (details shape, so the list and detail endpoints share it). */
export type MockChair = ChairDetails;

/** A barber stored in the mock database (details shape, so the list and detail endpoints share it). */
export type MockBarber = BarberDetails;

/**
 * A service stored in the mock database: one record with a price row per branch.
 * A branch with no row in `prices` is "unpriced" for that service.
 */
export interface MockService {
  id: number;
  nameAr: string;
  nameEn: string;
  createdAt: string;
  updatedAt: string | null;
  prices: ServiceBranchPayload[];
}

/**
 * A package stored in the mock database. Only what the backend stores: names, the service
 * ids and the package prices — the services' names, "before discount" totals and duration
 * are derived from the services' CURRENT prices when the package is read.
 */
export interface MockPackage {
  id: number;
  branchId: number;
  nameAr: string;
  nameEn: string;
  serviceIds: number[];
  regularPrice: number;
  vipPrice: number;
  homePrice: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string | null;
}

/**
 * An offer stored in the mock database. Only what the backend stores: names, banner, service
 * ids, prices, dates, booking cap and the stop timestamp — the services' names, "was" prices,
 * duration, `savingPercent` and the calculated `status` are derived when the offer is read.
 * (`bookingsCount` is always 0 until the bookings module exists, so it isn't stored.)
 */
export interface MockOffer {
  id: number;
  branchId: number;
  nameAr: string;
  nameEn: string;
  imageUrl: string | null;
  serviceIds: number[];
  regularPrice: number;
  vipPrice: number;
  homePrice: number | null;
  startDate: string;
  endDate: string | null;
  maxBookings: number | null;
  stoppedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/**
 * A coupon. Only the rules are stored; its status, `usedCount`, `remainingCount` and
 * `totalDiscount` are derived on every read (see `mock-coupons.ts`) from the stop button, today's
 * date and the bookings that used it — plus an "opening" use count / discount, standing for the
 * bookings of earlier months the mock doesn't hold.
 */
export interface MockCoupon {
  id: number;
  code: string;
  nameAr: string;
  nameEn: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  firstBookingOnly: boolean;
  allBranches: boolean;
  /** Empty when `allBranches`. */
  branchIds: number[];
  bookingTypes: BookingType[];
  stoppedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  openingUsedCount: number;
  openingDiscount: number;
}

/**
 * A customer's review of a booking. The customer, barber, branch and the booked items are read from
 * the booking it belongs to; only what the review itself holds is stored here.
 */
export interface MockReview {
  id: number;
  bookingId: number;
  /** 1 – 5. */
  barberRating: number;
  /** 1 – 5. */
  branchRating: number;
  comment: string | null;
  /** UTC ISO. */
  createdAt: string;
  /** The three below are set only while the review is hidden. */
  hiddenAt: string | null;
  hiddenByName: string | null;
  hideNote: string | null;
  /** Customer reports of this review. */
  reports: MockReviewReport[];
}

/** A customer's report of a review; open while `resolvedAt` is null. */
export interface MockReviewReport {
  id: number;
  customerId: number;
  reason: ReviewReportReason;
  note: string | null;
  /** UTC ISO. */
  createdAt: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
}

/**
 * A notification row (GET /notifications). `state` is the same for every user; `readByCurrentUser`
 * simulates the per-signed-in-user `isRead` — this mock has only one signed-in user at a time, so
 * a single flag on the row stands in for a real per-user read table.
 */
export interface MockNotification {
  id: number;
  type: NotificationType;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  branchId: number | null;
  branchNameAr: string | null;
  branchNameEn: string | null;
  bookingId: number | null;
  bookingNumber: string | null;
  cardPaymentId: number | null;
  supportMessageId: number | null;
  state: NotificationState;
  resolvedBy: string | null;
  readByCurrentUser: boolean;
  /** UTC ISO. */
  createdAt: string;
}

/** One service of a booking, snapshotted at booking time (later price edits don't change it). */
export interface MockBookingItem {
  serviceId: number;
  nameAr: string;
  nameEn: string;
  durationMinutes: number;
  price: number;
}

/** A customer of the salon (what the booking and customer screens show). */
export interface MockCustomer {
  id: number;
  fullName: string;
  phoneNumber: string;
  email: string;
  /** UTC ISO — "customer since". */
  createdAt: string;
  /** Points earned before the bookings of the mock (the start of the points history). */
  openingPoints: number;
}

/**
 * A booking stored in the mock database. Only what the backend stores — the booking number's
 * total, duration, end time, "Started" flag, waiting minutes and the allowed actions are derived
 * when it is read (see `mock-bookings.ts`).
 */
export interface MockBooking {
  id: number;
  bookingNumber: string;
  branchId: number;
  barberId: number;
  /** Null for Home bookings. */
  chairId: number | null;
  customerId: number;
  type: BookingType;
  status: BookingStatus;
  /** Salon-local (Cairo) wall clock, no offset: `yyyy-MM-ddTHH:mm:00`. */
  startAt: string;
  /** Cairo wall clock when "Start session" was pressed; absent / null = not started. */
  startedAt?: string | null;
  items: MockBookingItem[];
  paymentMethod: PaymentMethod;
  /** The coupon the customer used (null = none); the code and the discount are snapshotted. */
  couponId: number | null;
  couponCode: string | null;
  /** The EGP that coupon took off — fixed when the booking was made (0 = none). */
  couponDiscount: number;
  /** Points the customer used on this booking (0 = none). */
  pointsUsed: number;
  /** The discount those points gave, in EGP — fixed when the booking was made (0 = none). */
  pointsDiscount: number;
  /** How much LESS than the amount due the transfer screenshot shows (0 = the exact amount). */
  proofShortfall: number;
  /** Home bookings only. */
  homeAddress: string | null;
  /** Home bookings only: the customer's notes for the barber (null when none). */
  homeAddressNotes: string | null;
  /** Home bookings only: the map pin (null when the customer sent none). */
  homeLocation: { latitude: number; longitude: number } | null;
  /** UTC ISO — when the customer sent the payment proof (the "waiting" clock of the review queue). */
  submittedAt: string;
  /** UTC ISO — when an admin approved it, else null. */
  approvedAt: string | null;
  /** UTC ISO — when an admin rejected it, else null. */
  rejectedAt: string | null;
  /** Shown to the customer; set with `rejectedAt`. */
  rejectionReason: string | null;
  /** InstaPay / wallet only; null for Points / Card. */
  senderAccount: string | null;
  /** InstaPay / wallet only; null for Points / Card. */
  senderPhone: string | null;
  /** How many times the customer has resent proof after a non-final reject. */
  proofResubmitCount: number;
  /** Cairo wall clock, no offset; set only while `status` is PaymentRejected. */
  newProofDeadlineAt: string | null;
  /**
   * Whether the customer sent a screenshot with the transfer (InstaPay / wallet only) — some send
   * only the sender account/phone. Always true for Points / Card (no screenshot applies).
   */
  hasProofScreenshot: boolean;
  /** Cancelled / Expired / NoShow bookings only. */
  refund: BookingRefund | null;
  /** Cancelled bookings only: who cancelled it and why. */
  cancellation: BookingCancellation | null;
  /** Set only when `paymentMethod` is Card. */
  cardPayment: BookingCardPayment | null;
  /** Mock-only bookkeeping (not part of the API shape): when a card refund last failed, for the
   * "Failed card refunds" list's sort order; null once it is retried / marked refunded. */
  cardRefundFailedAt: string | null;
}

// ============================================================
// Constants
// ============================================================

/** Permissions granted to the `BranchManager` role. */
export const MOCK_MANAGER_PERMISSIONS: string[] = [
  "Booking.View",
  "Booking.Review",
  "Booking.Manage",
  "Booking.Cancel",
  "Customer.View",
  "Session.View",
  "Session.Manage",
  "Availability.View",
  "Branch.View",
  "Service.View",
  "Package.View",
  "Offer.View",
  "Barber.View",
  "Barber.Attendance",
  "Chair.View",
  "Offer.View",
  "Review.View",
  "Report.View",
];

/**
 * The mock Receptionist: can look at bookings (and cancel them), never review payments or end
 * sessions — handy to try a user who can see the queue but not act on it. Sign in as
 * `receptionist@…` in the mock.
 */
export const MOCK_RECEPTIONIST_PERMISSIONS: string[] = [
  "Booking.View",
  "Booking.Cancel",
  "Customer.View",
  "Session.View",
  "Availability.View",
];

/**
 * Default weekly working hours applied to every seeded branch.
 * Day 5 (Friday) is closed; all other days are open 10:00–22:00.
 */
const DEFAULT_WORKING_HOURS: BranchWorkingHour[] = [
  { dayOfWeek: 6, isOpen: true, openTime: "10:00:00", closeTime: "22:00:00" },
  { dayOfWeek: 0, isOpen: true, openTime: "10:00:00", closeTime: "22:00:00" },
  { dayOfWeek: 1, isOpen: true, openTime: "10:00:00", closeTime: "22:00:00" },
  { dayOfWeek: 2, isOpen: true, openTime: "10:00:00", closeTime: "22:00:00" },
  { dayOfWeek: 3, isOpen: true, openTime: "10:00:00", closeTime: "22:00:00" },
  { dayOfWeek: 4, isOpen: true, openTime: "10:00:00", closeTime: "22:00:00" },
  { dayOfWeek: 5, isOpen: false, openTime: null, closeTime: null },
];

// ============================================================
// Mock Database
// ============================================================

/**
 * One shared in-memory database for all mock repositories.
 *
 * Changes survive navigation but are reset on a full application reload.
 * Mock repositories should mutate this instance rather than keeping
 * their own copies so all screens stay in sync.
 */
@Injectable({ providedIn: "root" })
export class MockDb {
  // ----------------------------------------------------------
  // ID Counters
  // ----------------------------------------------------------

  nextRoleId = 4;
  nextUserId = 13;
  nextBranchId = 15;
  nextChairId = 1;
  nextBarberId = 1;
  nextServiceId = 1;
  nextPackageId = 1;
  nextOfferId = 1;
  nextCouponId = 7;
  /** Cancel reasons 1–4 are seeded. */
  nextCancelReasonId = 5;

  // ----------------------------------------------------------
  // Roles
  // ----------------------------------------------------------

  roles: MockRole[] = [
    {
      id: 1,
      name: "SuperAdmin",
      permissions: [...ALL_PERMISSIONS],
    },
    {
      id: 2,
      name: "BranchManager",
      permissions: [...MOCK_MANAGER_PERMISSIONS],
    },
    {
      id: 3,
      name: "Receptionist",
      permissions: [...MOCK_RECEPTIONIST_PERMISSIONS],
    },
  ];

  // ----------------------------------------------------------
  // Users
  // ----------------------------------------------------------

  users: MockUser[] = [
    this.user(1, "Omar Khaled", "admin@odel.com", 1, true, "1029005195"),
    this.user(2, "Layla Hassan", "manager@odel.com", 2, true, "1006677889"),
    this.user(3, "Karim Adel", "karim.adel@odel.com", 2, true, "1112223344"),
    this.user(4, "Nour Elsayed", "nour.elsayed@odel.com", 3, true, "1223334455"),
    this.user(5, "Youssef Nabil", "youssef.nabil@odel.com", 3, false, "1550001122"),
    this.user(6, "Mona Fathy", "mona.fathy@odel.com", 3, true, "1017788990"),
    this.user(7, "Hady Mahmoud", "hady.mahmoud@odel.com", 2, false, "1099887766"),
    this.user(8, "Salma Ragab", "salma.ragab@odel.com", 3, true, "1144556677"),
    this.user(9, "Adham Saeed", "adham.saeed@odel.com", 3, true, "1233221100"),
    this.user(10, "Dina Wagdy", "dina.wagdy@odel.com", 2, true, "1066554433"),
    this.user(11, "Tarek Fawzy", "tarek.fawzy@odel.com", 3, true, "1188776655"),
    this.user(12, "Rana Mostafa", "rana.mostafa@odel.com", 3, false, "1011223355"),
  ];

  // ----------------------------------------------------------
  // Branches
  // ----------------------------------------------------------

  branches: MockBranch[] = [
    this.branch(
      1,
      "الزمالك",
      "Zamalek",
      "8 Hassan Sabry St, Zamalek, Cairo",
      "+201020304050",
      [true, true, false],
      true,
      [4, 3, 1],
    ),
    this.branch(
      2,
      "المعادي",
      "Maadi",
      "Road 9, Maadi, Cairo",
      "+201112345678",
      [true, true, false],
      true,
      [5, 4, 1],
    ),
    this.branch(
      3,
      "مدينة نصر",
      "Nasr City",
      "12 Abbas El Akkad St, Nasr City, Cairo",
      "+201001102194",
      [true, true, true],
      true,
      [6, 4, 2],
    ),
    this.branch(
      4,
      "مصر الجديدة",
      "Heliopolis",
      "25 El Korba St, Heliopolis, Cairo",
      "+201223344556",
      [true, false, true],
      true,
      [3, 3, 0],
    ),
    this.branch(
      5,
      "القاهرة الجديدة",
      "New Cairo",
      "Tagamoa 1, Street 90, New Cairo",
      "+201551122334",
      [true, true, true],
      true,
      [8, 5, 3],
    ),
    this.branch(
      6,
      "الشيخ زايد",
      "Sheikh Zayed",
      "Arkan Plaza, Sheikh Zayed City, Giza",
      "+201066778899",
      [true, true, false],
      true,
      [4, 3, 2],
    ),
    this.branch(
      7,
      "السادس من أكتوبر",
      "6th of October",
      "Mall of Egypt, 26th of July Corridor, 6th of October",
      "+201144556677",
      [true, false, true],
      true,
      [5, 4, 0],
    ),
    this.branch(
      8,
      "الدقي",
      "Dokki",
      "14 Mesaha Square, Dokki, Giza",
      "+201288990011",
      [true, false, false],
      true,
      [2, 2, 0],
    ),
    this.branch(
      9,
      "المهندسين",
      "Mohandessin",
      "30 Gameat El Dowal El Arabeya St, Mohandessin, Giza",
      "+201017788990",
      [true, true, false],
      false,
      [3, 2, 1],
    ),
    this.branch(
      10,
      "سموحة - الإسكندرية",
      "Smouha, Alexandria",
      "45 Fawzy Moaz St, Smouha, Alexandria",
      "+201099887766",
      [true, true, true],
      true,
      [6, 4, 2],
    ),
    this.branch(
      11,
      "ستانلي - الإسكندرية",
      "Stanley, Alexandria",
      "Stanley Bridge Corniche, Alexandria",
      "+201233221100",
      [true, true, false],
      true,
      [4, 3, 1],
    ),
    this.branch(
      12,
      "طنطا",
      "Tanta",
      "7 El Geish St, Tanta, Gharbia",
      "+201011223344",
      [true, false, false],
      false,
      [0, 0, 0],
    ),
    this.branch(
      13,
      "المنصورة",
      "Mansoura",
      "El Gomhoreya St, Mansoura, Dakahlia",
      "+201188776655",
      [true, true, false],
      false,
      [2, 1, 0],
    ),
    this.branch(
      14,
      "الغردقة",
      "Hurghada",
      "Sheraton Road, Hurghada, Red Sea",
      "+201555443322",
      [true, true, true],
      false,
      [1, 0, 0],
    ),
  ];

  // ----------------------------------------------------------
  // Chairs
  // ----------------------------------------------------------

  /**
   * Seeded from each branch's `regularChairsCount` / `vipChairsCount`, so the
   * Branches and Chairs screens agree. Regular chairs are R1…Rn, VIP chairs V1…Vn.
   */
  chairs: MockChair[] = this.seedChairs();

  // ----------------------------------------------------------
  // Barbers
  // ----------------------------------------------------------

  /**
   * Seeded from each branch's `barbersCount`, so the Branches and Barbers screens
   * agree. Every visible branch keeps at least one active barber (the same invariant
   * the real backend enforces), and a few barbers start suspended.
   */
  barbers: MockBarber[] = this.seedBarbers();

  /**
   * Today's attendance sheet. A barber counts as present only if marked present on TODAY's Cairo
   * date, so an old entry silently expires at midnight, like the real API's daily sheet.
   */
  barberAttendance: Record<number, { date: string; isPresent: boolean }> = this.seedAttendance();

  // ----------------------------------------------------------
  // Services (menu & pricing)
  // ----------------------------------------------------------

  /**
   * Seeded from the branch list: every service is priced in every branch except a few
   * deliberately "unpriced" ones (e.g. a branch added after the service), and prices
   * scale with a per-branch factor. Home is only seeded in branches that allow home visits.
   */
  services: MockService[] = this.seedServices();

  // ----------------------------------------------------------
  // Packages
  // ----------------------------------------------------------

  /**
   * Seeded from the services above (so it must stay declared after `services`): each template
   * becomes a package in every branch where ALL its services are priced and active, with a
   * discount under the services' total — the same rules the backend enforces on create.
   */
  packages: MockPackage[] = this.seedPackages();

  // ----------------------------------------------------------
  // Offers
  // ----------------------------------------------------------

  /**
   * Seeded like packages (after `services`): each template becomes an offer in every branch where
   * ALL its services are priced and active, with prices under the services' total — and dates
   * relative to today (Cairo), so every status shows up: Active, Scheduled, Ended and Stopped.
   */
  offers: MockOffer[] = this.seedOffers();

  // ----------------------------------------------------------
  // Coupons
  // ----------------------------------------------------------

  /** One coupon per status (Active ×2, Scheduled, Ended, LimitReached, Stopped); dates relative to today (Cairo). */
  coupons: MockCoupon[] = buildCouponSeed();

  // ----------------------------------------------------------
  // Customers and bookings
  // ----------------------------------------------------------

  private readonly bookingSeed = buildMockBookingSeed(this, new Date());

  customers: MockCustomer[] = this.bookingSeed.customers;

  /**
   * Seeded after barbers, chairs and services (it needs them), with dates relative to NOW in Cairo
   * so every tab and status shows up: pending payment reviews waiting different times (some late),
   * confirmed bookings, one in progress, completed / cancelled / missed / rejected / expired ones
   * with their refunds, and Home bookings in the branches that allow them. Every read and write goes
   * through {@link settleBookings} first, so unreviewed bookings expire at their start time and open
   * Confirmed ones complete 2 hours after they end — like the real backend.
   */
  bookings: MockBooking[] = this.bookingSeed.bookings;

  // ----------------------------------------------------------
  // Reviews
  // ----------------------------------------------------------

  /** Customer reviews of the seed bookings: visible, hidden, stars only and low ratings (see `mock-reviews.ts`). */
  reviews: MockReview[] = buildReviewSeed(this.bookings);
  nextReviewId = 51;

  // ----------------------------------------------------------
  // Settings (one salon-wide record) and policies
  // ----------------------------------------------------------

  settings: SettingsData = buildSettingsSeed();

  // ----------------------------------------------------------
  // Help & support
  // ----------------------------------------------------------

  /** The contact details of the customer app, and the messages customers sent from it (see `mock-support.ts`). */
  supportInfo: SupportInfo = buildSupportInfoSeed();
  supportMessages: SupportMessage[] = buildSupportMessageSeed(this.customers, new Date());
  policies: SettingsPolicies = buildPoliciesSeed();

  // ----------------------------------------------------------
  // Notifications
  // ----------------------------------------------------------

  /** One per type (0-8), each tied to an existing seed row (see `mock-notifications.ts`). */
  notifications: MockNotification[] = buildNotificationSeed(
    this.bookings,
    this.branches,
    this.reviews,
    this.supportMessages,
  );
  nextNotificationId = 10;

  /** Pending / confirmed bookings of a barber that haven't ended — what blocks marking them absent. */
  upcomingBookingsCount(barberId: number, now: Date = new Date()): number {
    return upcomingBookingsCount(this.bookings, barberId, now);
  }

  /** Apply the time-driven status changes (expire unreviewed, auto-complete open ones). */
  settleBookings(now: Date = new Date()): void {
    settleBookings(this.bookings, now);
  }

  // ----------------------------------------------------------
  // Lookups
  // ----------------------------------------------------------

  /** Resolve a role id to its display name (empty string if unknown). */
  roleName(id: number): string {
    return this.roles.find((role) => role.id === id)?.name ?? "";
  }

  // ----------------------------------------------------------
  // Factory Helpers
  // ----------------------------------------------------------

  /** `branchId:name` of seeded chairs that start inactive (counts stay totals, as in the real API). */
  private static readonly INACTIVE_SEED = new Set(["2:R4", "5:V3", "9:R2"]);

  /** `branchId:position` (1-based inside the branch) of seeded barbers that start suspended. */
  private static readonly SUSPENDED_BARBERS = new Set(["1:4", "2:5", "5:7", "5:8", "9:2", "13:1"]);

  private static readonly BARBER_NAMES = [
    "Ahmed Fathy",
    "Mahmoud Saber",
    "Hassan Gamal",
    "Mostafa Ezzat",
    "Ali Hegazy",
    "Tamer Nabil",
    "Sherif Lotfy",
    "Walid Samir",
    "Yehia Adly",
    "Karim Mostafa",
    "Omar Adel",
    "Ziad Ramy",
    "Hossam Anwar",
    "Ibrahim Zaki",
    "Khaled Mounir",
    "Amr Diab Younes",
    "Mohamed Salah Eldin",
    "Ramy Sabry",
    "Adel Fouad",
    "Nader Hamdy",
    "Fady Boules",
    "Mina Samuel",
    "George Wahba",
    "Peter Ishak",
    "Sameh Hosny",
    "Bassem Yousry",
    "Essam Kamel",
    "Gaber Atef",
    "Hany Shaker",
    "Ismail Radwan",
    "Magdy Tawfik",
    "Nabil Sherbiny",
    "Osama Refaat",
    "Reda Mekawy",
    "Saad Zaghloul",
    "Taha Mansour",
    "Usama Badr",
    "Wael Gomaa",
    "Yasser Hamed",
    "Zakaria Awad",
    "Anas Farouk",
    "Badr Abdelaziz",
    "Fawzy Helmy",
    "Galal Moussa",
    "Hatem Ragheb",
    "Ihab Soliman",
    "Jamal Nasser",
    "Kamal Darwish",
    "Labib Shawky",
    "Maher Galal",
    "Nasser Eid",
    "Raouf Talaat",
    "Sayed Barakat",
    "Talaat Younis",
    "Wagdy Rizk",
  ];

  /** Phones of seeded barbers that match the API contract's examples. */
  private static readonly BARBER_PHONE_OVERRIDES: Record<string, string> = {
    "Karim Mostafa": "+201001234567",
    "Omar Adel": "+201112223344",
  };

  /** `[nameAr, nameEn, minutes, regular, vip, home price | null]` — base prices before the branch factor. */
  private static readonly SERVICE_SEED: Array<
    [string, string, number, number, number, number | null]
  > = [
    ["قص شعر", "Haircut", 30, 120, 200, 300],
    ["تشذيب اللحية", "Beard trim", 15, 60, 100, null],
    ["غسيل الشعر", "Hair wash", 10, 30, 50, null],
    ["صبغة شعر", "Hair colour", 90, 350, 500, 700],
    ["تنظيف البشرة", "Facial cleansing", 40, 180, 260, 300],
    ["علاج الشعر بالكيراتين", "Keratin treatment", 120, 600, 900, null],
    ["مانيكير", "Manicure", 30, 100, 150, 200],
    ["باديكير", "Pedicure", 45, 130, 190, null],
    ["حلاقة بالموس", "Classic shave", 20, 70, 110, 150],
    ["قص شعر أطفال", "Kids haircut", 20, 80, 120, 180],
  ];

  /** Price multiplier per branch id (missing = 1). */
  private static readonly BRANCH_PRICE_FACTOR: Record<number, number> = {
    1: 1.2,
    2: 1.1,
    4: 1.05,
    5: 1.25,
    6: 1.15,
    7: 1.1,
    8: 0.9,
    9: 1.1,
    12: 0.8,
    13: 0.85,
    14: 1.3,
  };

  /** `serviceId:branchId` pairs with NO price row ("unpriced"). */
  private static readonly UNPRICED_SERVICES = new Set([
    "4:8",
    "4:12",
    "4:13",
    "4:14",
    "10:14",
    "6:12",
    "6:13",
  ]);

  /** `serviceId:branchId` pairs that are priced but inactive. */
  private static readonly INACTIVE_SERVICES = new Set(["6:2", "8:5", "3:9", "5:11", "9:3", "7:6"]);

  private seedServices(): MockService[] {
    const now = new Date().toISOString();
    const services = MockDb.SERVICE_SEED.map(
      ([nameAr, nameEn, minutes, regular, vip, home], index): MockService => {
        const id = index + 1;
        const prices: ServiceBranchPayload[] = [];

        for (const branch of this.branches) {
          const key = `${id}:${branch.id}`;
          if (MockDb.UNPRICED_SERVICES.has(key)) continue;

          const factor = MockDb.BRANCH_PRICE_FACTOR[branch.id] ?? 1;
          const offersHome = home !== null && branch.allowsHome;
          prices.push({
            branchId: branch.id,
            durationMinutes: minutes,
            regularPrice: Math.round(regular * factor),
            vipPrice: Math.round(vip * factor),
            isHomeAvailable: offersHome,
            homePrice: offersHome ? Math.round(home * factor) : null,
            isActive: !MockDb.INACTIVE_SERVICES.has(key),
          });
        }

        return { id, nameAr, nameEn, createdAt: now, updatedAt: null, prices };
      },
    );

    this.nextServiceId = services.length + 1;
    return services;
  }

  /** `[nameAr, nameEn, serviceIds, regular discount, vip discount, home discount]` (1 − discount = price ÷ total). */
  private static readonly PACKAGE_SEED: Array<[string, string, number[], number, number, number]> =
    [
      ["الجنتل الكلاسيكي", "Classic Groom", [1, 2, 3], 0.9, 0.85, 0.9],
      ["الجنتلمان", "Gentleman", [1, 3, 5], 0.88, 0.85, 0.88],
      ["العناية المنزلية", "Home Refresh", [1, 5, 9], 0.9, 0.88, 0.85],
      ["باقة العريس", "Groom Deluxe", [1, 2, 9, 5], 0.85, 0.8, 0.85],
      ["باقة الأطفال", "Kids Duo", [10, 3], 0.9, 0.9, 0.9],
      ["اللون والعناية", "Colour & Care", [4, 3], 0.92, 0.9, 0.9],
    ];

  /** `branchId:template position (1-based)` of seeded packages that start inactive. */
  private static readonly INACTIVE_PACKAGES = new Set(["1:3", "2:2", "5:4", "9:1"]);

  private seedPackages(): MockPackage[] {
    const now = new Date().toISOString();
    const packages: MockPackage[] = [];
    let id = 1;

    for (const branch of this.branches) {
      MockDb.PACKAGE_SEED.forEach(([nameAr, nameEn, serviceIds, regular, vip, home], index) => {
        const rows = serviceIds.map((serviceId) =>
          this.services
            .find((s) => s.id === serviceId)
            ?.prices.find((p) => p.branchId === branch.id),
        );
        if (rows.some((row) => !row || !row.isActive)) return;

        const priced = rows as ServiceBranchPayload[];
        const total = (pick: (p: ServiceBranchPayload) => number) =>
          priced.reduce((sum, p) => sum + pick(p), 0);
        const price = (value: number, discount: number) => Math.round((value * discount) / 5) * 5;
        const allHome = priced.every((p) => p.isHomeAvailable);

        packages.push({
          id: id++,
          branchId: branch.id,
          nameAr,
          nameEn,
          serviceIds: [...serviceIds],
          regularPrice: price(
            total((p) => p.regularPrice),
            regular,
          ),
          vipPrice: price(
            total((p) => p.vipPrice),
            vip,
          ),
          homePrice: allHome
            ? price(
                total((p) => p.homePrice ?? 0),
                home,
              )
            : null,
          isActive: !MockDb.INACTIVE_PACKAGES.has(`${branch.id}:${index + 1}`),
          createdAt: now,
          updatedAt: null,
        });
      });
    }

    this.nextPackageId = id;
    return packages;
  }

  /**
   * `[nameAr, nameEn, serviceIds, regular, vip, home discount, start (days from today),
   *   end (days from today, null = no end), max bookings (null = no limit), stopped, banner hue (null = none)]`
   */
  private static readonly OFFER_SEED: Array<
    [
      string,
      string,
      number[],
      number,
      number,
      number,
      number,
      number | null,
      number | null,
      boolean,
      number | null,
    ]
  > = [
    ["عرض نهاية الأسبوع", "Weekend Offer", [1, 2, 3], 0.78, 0.78, 0.8, -5, 10, 50, false, 30],
    ["توهج الصيف", "Summer Glow", [1, 3, 5], 0.85, 0.82, 0.85, -30, null, null, false, 200],
    ["عرض رمضان", "Ramadan Special", [1, 2, 5], 0.8, 0.8, 0.8, 7, 21, 100, false, 280],
    ["العودة للمدارس", "Back to School", [10, 3], 0.88, 0.88, 0.88, -40, -10, 30, false, null],
    ["تخفيضات خاطفة", "Flash Sale", [1, 5, 9], 0.75, 0.75, 0.75, -2, 3, 20, true, 0],
    ["عرض السنة", "Yearly Offer", [4, 3], 0.9, 0.9, 0.9, 30, null, null, false, null],
  ];

  /** A flat 16:9 gradient standing in for an uploaded banner (an inline image, no network). */
  private banner(hue: number): string {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675"><defs>` +
      `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},55%,46%)"/>` +
      `<stop offset="1" stop-color="hsl(${hue + 40},60%,28%)"/></linearGradient></defs>` +
      `<rect width="1200" height="675" fill="url(#g)"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  private seedOffers(): MockOffer[] {
    const now = new Date().toISOString();
    const today = cairoToday();
    const offers: MockOffer[] = [];
    let id = 1;

    for (const branch of this.branches) {
      for (const [
        nameAr,
        nameEn,
        serviceIds,
        regular,
        vip,
        home,
        start,
        end,
        max,
        stopped,
        hue,
      ] of MockDb.OFFER_SEED) {
        const rows = serviceIds.map((serviceId) =>
          this.services
            .find((s) => s.id === serviceId)
            ?.prices.find((p) => p.branchId === branch.id),
        );
        if (rows.some((row) => !row || !row.isActive)) continue;

        const priced = rows as ServiceBranchPayload[];
        const total = (pick: (p: ServiceBranchPayload) => number) =>
          priced.reduce((sum, p) => sum + pick(p), 0);
        const price = (value: number, discount: number) => Math.round((value * discount) / 5) * 5;
        const allHome = priced.every((p) => p.isHomeAvailable);

        offers.push({
          id: id++,
          branchId: branch.id,
          nameAr,
          nameEn,
          imageUrl: hue === null ? null : this.banner(hue),
          serviceIds: [...serviceIds],
          regularPrice: price(
            total((p) => p.regularPrice),
            regular,
          ),
          vipPrice: price(
            total((p) => p.vipPrice),
            vip,
          ),
          homePrice: allHome
            ? price(
                total((p) => p.homePrice ?? 0),
                home,
              )
            : null,
          startDate: addDays(today, start),
          endDate: end === null ? null : addDays(today, end),
          maxBookings: max,
          stoppedAt: stopped ? now : null,
          createdAt: now,
          updatedAt: null,
        });
      }
    }

    this.nextOfferId = id;
    return offers;
  }

  /**
   * The first active barber (who has upcoming bookings in the seeded bookings) starts the day
   * PRESENT, so the locked switch ("can't be marked absent") shows on the attendance page the
   * moment it opens.
   */
  private seedAttendance(): Record<number, { date: string; isPresent: boolean }> {
    const first = this.barbers.find((b) => b.isActive);
    return first ? { [first.id]: { date: cairoToday(), isPresent: true } } : {};
  }

  private seedBarbers(): MockBarber[] {
    const barbers: MockBarber[] = [];
    let id = 1;
    const now = new Date().toISOString();
    const operators = ["0", "1", "2", "5"];

    for (const branch of this.branches) {
      for (let n = 1; n <= branch.barbersCount; n++) {
        const fullName = MockDb.BARBER_NAMES[(id - 1) % MockDb.BARBER_NAMES.length];
        const generated = `+201${operators[id % 4]}${String(10000000 + ((id * 7654321) % 89999999))}`;

        barbers.push({
          id,
          branchId: branch.id,
          branchNameAr: branch.nameAr,
          branchNameEn: branch.nameEn,
          fullName,
          phone: MockDb.BARBER_PHONE_OVERRIDES[fullName] ?? generated,
          imageUrl: null,
          isActive: !MockDb.SUSPENDED_BARBERS.has(`${branch.id}:${n}`),
          createdAt: now,
          updatedAt: null,
        });
        id++;
      }
    }

    this.nextBarberId = id;
    return barbers;
  }

  private seedChairs(): MockChair[] {
    const chairs: MockChair[] = [];
    let id = 1;
    const now = new Date().toISOString();

    for (const branch of this.branches) {
      const groups: Array<[ChairType, string, number]> = [
        [ChairType.Regular, "R", branch.regularChairsCount],
        [ChairType.Vip, "V", branch.vipChairsCount],
      ];

      for (const [type, prefix, count] of groups) {
        for (let n = 1; n <= count; n++) {
          const name = `${prefix}${n}`;
          chairs.push({
            id: id++,
            branchId: branch.id,
            branchNameAr: branch.nameAr,
            branchNameEn: branch.nameEn,
            name,
            type,
            isActive: !MockDb.INACTIVE_SEED.has(`${branch.id}:${name}`),
            createdAt: now,
            updatedAt: null,
          });
        }
      }
    }

    this.nextChairId = id;
    return chairs;
  }

  /**
   * Build a {@link MockUser} with the shared defaults applied
   * (`countryCode`, `imageUrl`).
   */
  private user(
    id: number,
    fullName: string,
    email: string,
    roleId: number,
    status: boolean,
    phoneNumber: string,
  ): MockUser {
    return {
      id,
      fullName,
      email,
      countryCode: "+20",
      phoneNumber,
      roleId,
      status,
      imageUrl: null,
    };
  }

  /**
   * Build a {@link MockBranch} with the default working hours and
   * timestamps applied.
   *
   * @param types  Tuple of `[allowsRegular, allowsVip, allowsHome]`.
   * @param counts Tuple of `[barbers, regularChairs, vipChairs]`.
   */
  private branch(
    id: number,
    nameAr: string,
    nameEn: string,
    address: string,
    phone: string,
    types: [boolean, boolean, boolean],
    isVisible: boolean,
    counts: [number, number, number],
  ): MockBranch {
    return {
      id,
      nameAr,
      nameEn,
      address,
      phone,
      allowsRegular: types[0],
      allowsVip: types[1],
      allowsHome: types[2],
      isVisible,
      barbersCount: counts[0],
      regularChairsCount: counts[1],
      vipChairsCount: counts[2],
      mapUrl: null,
      instaPayAccount: null,
      walletNumber: null,
      workingHours: DEFAULT_WORKING_HOURS.map((hour) => ({ ...hour })),
      createdAt: new Date().toISOString(),
      updatedAt: null,
    };
  }
}
