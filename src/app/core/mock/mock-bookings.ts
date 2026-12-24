import {
  BookingCardPayment,
  BookingRefund,
  BookingStatus,
  BookingType,
  CancelReason,
  CardPaymentStatus,
  PaymentMethod,
  RefundStatus,
} from "@modules/bookings/model/booking.model";
import { ChairType } from "@modules/chairs/model/chair.model";
import { addMinutesToStartAt, cairoNow, cairoStartAt } from "@shared/utils/booking-dates.util";
import { addDays, cairoToday } from "@shared/utils/salon-date.util";
import { SEED_COUPON_SUMMER20, buildCouponSeed, couponDiscountFor } from "./mock-coupons";
import type {
  MockBarber,
  MockBooking,
  MockBranch,
  MockChair,
  MockCustomer,
  MockService,
} from "./mock-db";

/**
 * Seed data and business rules for the mock bookings. Everything here is a pure function of the
 * stored {@link MockBooking} rows and "now" (in Cairo), so the mock keeps moving like the real
 * backend: open confirmed bookings complete 2 hours after they end, and a barber's "upcoming
 * bookings" are whatever is still confirmed and not over.
 */

/** Confirmed bookings left open are completed automatically this long after they end. */
export const AUTO_COMPLETE_AFTER_MINUTES = 120;

const FIRST_BOOKING_ID = 401;
const FIRST_CUSTOMER_ID = 1001;
const MINUTE = 60_000;

// ============================================================
// Derived values
// ============================================================

export function bookingNumberOf(id: number): string {
  return `OD-${String(id).padStart(6, "0")}`;
}

/** The services' total, before any points discount. */
export function bookingSubtotal(b: MockBooking): number {
  return round2(b.items.reduce((sum, item) => sum + item.price, 0));
}

/**
 * What the customer PAID: the subtotal minus the coupon and the points discount (0 = paid fully
 * with points).
 */
export function bookingTotal(b: MockBooking): number {
  return round2(bookingSubtotal(b) - b.couponDiscount - b.pointsDiscount);
}

/**
/** Sum of the services' durations. */
export function bookingDuration(b: MockBooking): number {
  return b.items.reduce((sum, item) => sum + item.durationMinutes, 0);
}

/** Cairo wall clock of the end of the booking (`startAt` + the services' duration). */
export function bookingEndAt(b: MockBooking): string {
  return addMinutesToStartAt(b.startAt, bookingDuration(b)) ?? b.startAt;
}

/** Confirmed and not over yet. */
function isOpenAndNotEnded(b: MockBooking, now: Date): boolean {
  return b.status === BookingStatus.Confirmed && bookingEndAt(b) > cairoNow(now);
}

/** Confirmed and not over yet — the bookings that keep a present barber from leaving and that show under the Upcoming tab. */
export function isUpcomingBooking(b: MockBooking, now: Date): boolean {
  return isOpenAndNotEnded(b, now);
}

/** Confirmed and between its start and its end — shown as "Started". */
export function isBookingInProgress(b: MockBooking, now: Date): boolean {
  const clock = cairoNow(now);
  return b.status === BookingStatus.Confirmed && b.startAt <= clock && clock < bookingEndAt(b);
}

/** What the server allows: "End session" only for a Confirmed booking that has started. */
export function canCompleteBooking(b: MockBooking, now: Date): boolean {
  return b.status === BookingStatus.Confirmed && b.startAt <= cairoNow(now);
}

/** How early "Start session" is allowed, in minutes before the booked time. */
export const START_EARLY_MINUTES = 15;

/**
 * What the server allows: "Start session" for a Confirmed booking that hasn't been started, from
 * 15 minutes before its time until its end.
 */
export function canStartBooking(b: MockBooking, now: Date): boolean {
  if (b.status !== BookingStatus.Confirmed || b.startedAt) return false;
  const clock = cairoNow(now);
  const opens = addMinutesToStartAt(b.startAt, -START_EARLY_MINUTES) ?? b.startAt;
  return opens <= clock && clock < bookingEndAt(b);
}

/** "Missed" is refused once the session was started. */
export function canNoShowBooking(b: MockBooking, now: Date): boolean {
  return canCompleteBooking(b, now) && !b.startedAt;
}

/**
 * What the server allows: staff can cancel a Confirmed booking until it ends (409 after that).
 */
export function canCancelBooking(b: MockBooking, now: Date): boolean {
  return isOpenAndNotEnded(b, now);
}

/**
 * A missed booking's refund: the price minus the no-show fee.
 * @param feePercent share of the price the customer loses — Settings → Cancellation & penalty
 *   (`noShowFeePercent`), so it is passed in, never fixed here.
 */
export function noShowRefund(
  total: number,
  feePercent: number,
): { amount: number; feeAmount: number } {
  const feeAmount = Math.round(total * feePercent) / 100;
  return { amount: Math.round((total - feeAmount) * 100) / 100, feeAmount };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Marks an online (Card / Wallet) booking's refund as sent — the automatic refund on cancel / no-show
 * (always succeeds in the mock), and a successful "Retry refund" / "Refunded from Paymob". Mirrors
 * `refund.status` to Sent when the booking has one (cancel / no-show already gave it a refund row).
 */
export function settleCardRefund(b: MockBooking, now: Date): void {
  if (!b.cardPayment) return;
  b.cardPayment = {
    ...b.cardPayment,
    status: CardPaymentStatus.Refunded,
    refundedAt: now.toISOString(),
    failureMessage: null,
  };
  b.cardRefundFailedAt = null;
  if (b.refund) b.refund = { ...b.refund, status: RefundStatus.Sent };
}

/**
 * A Wallet payment that can only be refunded from the Paymob dashboard (the server's setting, on in
 * the mock): there is no "Retry refund", staff refund it there and then mark it refunded here.
 */
export function isManualRefundOnly(b: MockBooking): boolean {
  return b.paymentMethod === PaymentMethod.Wallet;
}

/** Confirmed bookings of one barber that haven't ended. */
export function upcomingBookingsCount(
  bookings: readonly MockBooking[],
  barberId: number,
  now: Date,
): number {
  return bookings.filter((b) => b.barberId === barberId && isUpcomingBooking(b, now)).length;
}

/** Completed / missed bookings of a customer, across all branches (the details "Customer" card). */
export function customerStats(
  bookings: readonly MockBooking[],
  customerId: number,
): { visitsCount: number; noShowCount: number } {
  const mine = bookings.filter((b) => b.customerId === customerId);
  return {
    visitsCount: mine.filter((b) => b.status === BookingStatus.Completed).length,
    noShowCount: mine.filter((b) => b.status === BookingStatus.NoShow).length,
  };
}

/** The Cairo calendar day of a UTC instant (`yyyy-MM-dd`). */
export function cairoDayOf(iso: string): string {
  return cairoToday(new Date(iso));
}

// ============================================================
// Time-driven status changes
// ============================================================

/**
 * Applies what the backend does on its own, in place: a Confirmed booking left open is COMPLETED
 * 2 hours after it ends.
 */
export function settleBookings(bookings: MockBooking[], now: Date): void {
  const clock = cairoNow(now);
  for (const b of bookings) {
    if (b.status !== BookingStatus.Confirmed) continue;
    const done = addMinutesToStartAt(bookingEndAt(b), AUTO_COMPLETE_AFTER_MINUTES);
    if (done !== null && done <= clock) b.status = BookingStatus.Completed;
  }
}

// ============================================================
// Seed
// ============================================================

/** What the seed reads from the database (it must be built after these are). */
export interface BookingSeedSource {
  branches: MockBranch[];
  barbers: MockBarber[];
  chairs: MockChair[];
  services: MockService[];
}

/** Seed value of Settings → Points: 10 points are worth EGP 1 as a discount. */
const POINTS_PER_EGP = 10;

/** Points some customers already had before the bookings of the seed (by index in `CUSTOMERS`). */
const OPENING_POINTS: Record<number, number> = { 0: 1200, 1: 600, 4: 3000, 5: 200 };

const CUSTOMERS: Array<[string, string]> = [
  ["Ahmed Hassan", "+201001234567"],
  ["Nader Samir", "+201223091144"],
  ["Adam Roshdy", "+201006651200"],
  ["Khaled Tarek", "+201017772310"],
  ["Hesham Yousry", "+201145558821"],
  ["Omar Fawzy", "+201090011223"],
  ["Tarek Anwar", "+201112223344"],
  ["Yassin Maged", "+201551234567"],
  ["Karim Sherif", "+201066778899"],
  // Registered, never booked (the seed rows only use the first nine).
  ["Mostafa Gamal", "+201201122334"],
  ["Salma Adel", "+201144556677"],
];

const HOME_ADDRESSES = [
  // Saved Home address: "Area · Street · Bldg, Floor, Apt" (English customer).
  "Nasr City, 7th District · Abbas El Akkad · Bldg 12, Floor 4, Apt 8",
  // Saved Home address of an Arabic customer: the words follow the customer's language.
  "مدينة نصر، الحي السابع · عباس العقاد · مبنى 12، الدور 4، شقة 8",
  // Hotel: "Hotel name · Room".
  "Marriott Cairo · Room 1204",
  // Older booking: free text.
  "9 Road 233, Degla, Maadi, Cairo — floor 2",
];

/** Notes for the barber / map pin per home address (same index); null = none sent. */
const HOME_EXTRAS: Array<{
  notes: string | null;
  location: { latitude: number; longitude: number } | null;
}> = [
  { notes: "Ring the bell twice", location: { latitude: 30.0561, longitude: 31.3439 } },
  { notes: null, location: { latitude: 30.0626, longitude: 31.3219 } },
  { notes: "Call me from the lobby", location: null },
  { notes: null, location: null },
];

interface SeedRow {
  /** Minutes from now (negative = earlier), or `"<days>@HH:mm"` for another day. */
  when: number | string;
  /** Index among the branch's ACTIVE barbers. */
  barber: number;
  type: BookingType;
  status: BookingStatus;
  /** Service ids (1-based position in the services seed). */
  services: number[];
  method: PaymentMethod;
  /** Index into the customers list. */
  customer: number;
  /** Minutes since the customer booked and paid. */
  paidAgo?: number;
  /** Refund state for Cancelled / NoShow. */
  refund?: RefundStatus;
  /** Cancelled: the staff member who cancelled it (otherwise the customer did). */
  byBranch?: string;
  /** Points the customer used (a Points booking uses enough for the whole price). */
  points?: number;
  /** The seed coupon the customer used (its discount is worked out from the booking's subtotal). */
  coupon?: number;
  /** Card / Wallet bookings only. Defaults to Paid. */
  cardStatus?: CardPaymentStatus;
  /** Card / Wallet bookings with `cardStatus: RefundFailed` only — defaults to the contract's example message. */
  cardFailure?: string;
}

const R = BookingType.Regular;
const V = BookingType.Vip;
const CF = BookingStatus.Confirmed;
const CP = BookingStatus.Completed;
const NS = BookingStatus.NoShow;
const CN = BookingStatus.Cancelled;
const CARD = PaymentMethod.Card;
const WALLET = PaymentMethod.Wallet;
const POINTS = PaymentMethod.Points;
const WAITING = RefundStatus.Waiting;
const SENT = RefundStatus.Sent;
const CARD_PAID = CardPaymentStatus.Paid;
const CARD_REFUNDED = CardPaymentStatus.Refunded;
const CARD_FAILED = CardPaymentStatus.RefundFailed;

/** The contract's own example wording for a failed automatic card refund. */
const DEFAULT_CARD_REFUND_FAILURE = "Paymob refused the refund or couldn't be reached.";

const row = (
  when: number | string,
  barber: number,
  type: BookingType,
  status: BookingStatus,
  services: number[],
  method: PaymentMethod,
  customer: number,
  extra: Partial<SeedRow> = {},
): SeedRow => ({ when, barber, type, status, services, method, customer, ...extra });

/** A day in minutes. */
const DAY = 24 * 60;

/** Why the seeded customers cancelled (some gave none). */
const CUSTOMER_REASONS: Array<CancelReason | null> = [
  CancelReason.ChangeOfPlans,
  CancelReason.BookedByMistake,
  CancelReason.WantAnotherTime,
  null,
];

/** What the staff wrote when the branch cancelled a seeded booking. */
const BRANCH_CANCEL_NOTE = "The barber is sick and no other barber is available";

/**
 * Bookings in branch 1 (the one the pages open on), so every state is easy to find and test. Every
 * booking is paid (Card, Wallet or Points) and confirmed at once. In id order (401 …):
 *
 * - 401 Confirmed, paid by Card — starts in 90 minutes;
 * - 402 Confirmed (VIP), paid by Wallet — starts in 2 hours;
 * - 403 Confirmed and Started, paid by Card — began 25 minutes ago;
 * - 404 Completed, paid by Card — earlier today;
 * - 405 Missed, paid by Wallet — the refund (minus the no-show fee) was already sent;
 * - 406 Cancelled by the customer, paid by Card — refund already sent;
 * - 407 Cancelled by the branch (VIP), paid by Wallet — the automatic refund FAILED and the wallet
 *   can only be refunded from the Paymob dashboard (no "Retry refund", only "Refunded from Paymob");
 * - 408 Confirmed, paid fully with points — no payment, nothing to give back;
 * - 409 Confirmed, with the SUMMER20 coupon and EGP 40 off with 400 points — the card payment is the rest;
 * - 410 Cancelled by the customer, paid fully with points — the points came back, no refund;
 * - 411 Cancelled by the branch, paid by Card — the automatic refund FAILED (Paymob): the failed
 *   refunds list and the "Retry refund" / "Refunded from Paymob" actions can be tried on it.
 *
 * The open ones (401-403) belong to the first and third barbers, so the second one has no upcoming
 * bookings and its barbers can be given leave freely. The other branches have no bookings.
 */
const SEED: ReadonlyArray<[number, SeedRow[]]> = [
  [
    1,
    [
      row(90, 0, R, CF, [1, 3], CARD, 0, { paidAgo: 40 }),
      row(120, 2, V, CF, [1, 2], WALLET, 1, { paidAgo: 100 }),
      row(-25, 2, R, CF, [1, 2], CARD, 2),
      row(-150, 1, R, CP, [1], CARD, 5),
      row(-300, 1, R, NS, [1], WALLET, 6, { refund: SENT, cardStatus: CARD_REFUNDED }),
      row("-1@15:00", 1, R, CN, [1], CARD, 7, { refund: SENT, cardStatus: CARD_REFUNDED }),
      row("-3@12:30", 1, V, CN, [1, 3], WALLET, 8, {
        refund: WAITING,
        byBranch: "Mona Ibrahim",
        cardStatus: CARD_FAILED,
      }),
      row(30, 0, R, CF, [1], POINTS, 4, { paidAgo: 5 }),
      row(240, 0, R, CF, [1, 2], CARD, 1, {
        paidAgo: 40,
        points: 400,
        coupon: SEED_COUPON_SUMMER20,
      }),
      row("-1@17:00", 1, R, CN, [1], POINTS, 4),
      row("-2@11:00", 1, R, CN, [1], CARD, 5, {
        refund: WAITING,
        byBranch: "Mona Ibrahim",
        cardStatus: CARD_FAILED,
      }),
    ],
  ],
];

/** Wall-clock `startAt` of a seed row: minutes from now, or `"<days>@HH:mm"`. */
function startAtOf(when: number | string, now: Date): string {
  if (typeof when === "number") return cairoStartAt(when, now);
  const [days, time] = when.split("@");
  return `${addDays(cairoToday(now), Number(days))}T${time}:00`;
}

/**
 * Builds the customers and bookings the mock starts with. Must run after the branches, barbers,
 * chairs and services exist. Rows that don't fit the data (an unknown branch, a branch with no
 * active barber) are skipped, never half-built.
 */
export function buildMockBookingSeed(
  db: BookingSeedSource,
  now: Date,
): { customers: MockCustomer[]; bookings: MockBooking[] } {
  const couponSeed = buildCouponSeed(now);
  const customers: MockCustomer[] = CUSTOMERS.map(([fullName, phoneNumber], index) => ({
    id: FIRST_CUSTOMER_ID + index,
    fullName,
    phoneNumber,
    email: `${fullName.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    createdAt: new Date(now.getTime() - (40 + index * 23) * DAY * MINUTE).toISOString(),
    openingPoints: OPENING_POINTS[index] ?? 0,
  }));

  const bookings: MockBooking[] = [];
  let nextId = FIRST_BOOKING_ID;
  let homeIndex = 0;
  let nextCardPaymentId = 1;

  for (const [branchId, rows] of SEED) {
    const branch = db.branches.find((b) => b.id === branchId);
    const barbers = db.barbers.filter((b) => b.branchId === branchId && b.isActive);
    if (!branch || !barbers.length) continue;

    for (const seedRow of rows) {
      const barber = barbers[seedRow.barber % barbers.length];

      const items = seedRow.services.flatMap((serviceId) => {
        const service = db.services.find((s) => s.id === serviceId);
        if (!service) return [];
        const prices = service.prices.find((p) => p.branchId === branchId) ?? service.prices[0];
        if (!prices) return [];
        const price =
          seedRow.type === BookingType.Vip
            ? prices.vipPrice
            : seedRow.type === BookingType.Home
              ? (prices.homePrice ?? prices.regularPrice)
              : prices.regularPrice;
        return [
          {
            serviceId,
            nameAr: service.nameAr,
            nameEn: service.nameEn,
            durationMinutes: prices.durationMinutes,
            price,
          },
        ];
      });
      if (!items.length) continue;

      const chairs = db.chairs.filter(
        (c) =>
          c.branchId === branchId &&
          c.isActive &&
          c.type === (seedRow.type === BookingType.Vip ? ChairType.Vip : ChairType.Regular),
      );
      const chair =
        seedRow.type === BookingType.Home ? null : (chairs[seedRow.barber % chairs.length] ?? null);

      const id = nextId++;
      const subtotal = items.reduce((sum, item) => sum + item.price, 0);
      const coupon = seedRow.coupon ? couponSeed.find((c) => c.id === seedRow.coupon) : undefined;
      const couponDiscount = coupon ? couponDiscountFor(coupon, subtotal) : 0;
      const pointsUsed =
        seedRow.method === POINTS
          ? Math.round((subtotal - couponDiscount) * POINTS_PER_EGP)
          : (seedRow.points ?? 0);
      const pointsDiscount = round2(pointsUsed / POINTS_PER_EGP);
      // what the customer paid — a refund never gives back coupon or points money
      const total = round2(subtotal - couponDiscount - pointsDiscount);
      const ago = (minutes: number): string =>
        new Date(now.getTime() - minutes * MINUTE).toISOString();

      let refund: MockBooking["refund"] = null;
      if (seedRow.refund !== undefined) {
        const fee = seedRow.status === NS ? round2(total * 0.2) : null;
        refund = { status: seedRow.refund, amount: round2(total - (fee ?? 0)), feeAmount: fee };
      }

      const isHome = seedRow.type === BookingType.Home;
      const homeSlot = isHome ? homeIndex++ % HOME_ADDRESSES.length : 0;

      const customer = customers[seedRow.customer % customers.length];
      const paidAt = ago((seedRow.paidAgo ?? 3 * DAY) + 20);

      let cardPayment: BookingCardPayment | null = null;
      let cardRefundFailedAt: string | null = null;
      if (seedRow.method === CARD || seedRow.method === WALLET) {
        const status = seedRow.cardStatus ?? CARD_PAID;
        const isCard = seedRow.method === CARD;
        cardPayment = {
          paymentId: nextCardPaymentId++,
          reference: `${bookingNumberOf(id)}-1`,
          transactionId: 280_000_000 + id * 37,
          // A wallet shows its type as the "brand" and the last 4 digits of its number.
          cardBrand: isCard ? (id % 2 === 0 ? "Visa" : "Mastercard") : "VodafoneCash",
          cardLast4: isCard ? (id % 2 === 0 ? "4242" : "5100") : customer.phoneNumber.slice(-4),
          paidAt,
          status,
          refundAmount: total,
          refundedAt: status === CARD_REFUNDED ? ago(30) : null,
          failureMessage:
            status === CARD_FAILED ? (seedRow.cardFailure ?? DEFAULT_CARD_REFUND_FAILURE) : null,
        };
        if (status === CARD_FAILED) cardRefundFailedAt = ago(45);
      }

      bookings.push({
        id,
        bookingNumber: bookingNumberOf(id),
        branchId,
        barberId: barber.id,
        chairId: chair?.id ?? null,
        customerId: customer.id,
        type: seedRow.type,
        status: seedRow.status,
        startAt: startAtOf(seedRow.when, now),
        items,
        paymentMethod: seedRow.method,
        couponId: coupon?.id ?? null,
        couponCode: coupon?.code ?? null,
        couponDiscount,
        pointsUsed,
        pointsDiscount,
        homeAddress: isHome ? HOME_ADDRESSES[homeSlot] : null,
        homeAddressNotes: isHome ? HOME_EXTRAS[homeSlot].notes : null,
        homeLocation: isHome ? HOME_EXTRAS[homeSlot].location : null,
        createdAt: paidAt,
        refund,
        cardPayment,
        cardRefundFailedAt,
        cancellation:
          seedRow.status === CN
            ? {
                // A few hours before the start (the start is salon-local; close enough for a mock).
                cancelledAt: new Date(
                  Date.parse(`${startAtOf(seedRow.when, now)}Z`) - 5 * 60 * MINUTE,
                ).toISOString(),
                cancelledByBranch: seedRow.byBranch !== undefined,
                cancelledByName: seedRow.byBranch ?? null,
                reason: seedRow.byBranch !== undefined ? null : CUSTOMER_REASONS[id % 4],
                note: seedRow.byBranch !== undefined ? BRANCH_CANCEL_NOTE : null,
              }
            : null,
      });
    }
  }

  return { customers, bookings };
}

// ============================================================
// Test helper
// ============================================================

/**
 * `count` Confirmed bookings of one barber that start in the next hours — for tests that need a
 * barber with upcoming bookings (assign it to `db.bookings`).
 */
export function upcomingBookingsFor(barberId: number, count: number, branchId = 1): MockBooking[] {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => ({
    id: 900_000 + barberId * 100 + i,
    bookingNumber: bookingNumberOf(900_000 + barberId * 100 + i),
    branchId,
    barberId,
    chairId: null,
    customerId: FIRST_CUSTOMER_ID,
    type: BookingType.Regular,
    status: BookingStatus.Confirmed,
    startAt: cairoStartAt(60 * (i + 1), now),
    items: [{ serviceId: 1, nameAr: "قص شعر", nameEn: "Haircut", durationMinutes: 30, price: 100 }],
    paymentMethod: PaymentMethod.Card,
    couponId: null,
    couponCode: null,
    couponDiscount: 0,
    pointsUsed: 0,
    pointsDiscount: 0,
    homeAddress: null,
    homeAddressNotes: null,
    homeLocation: null,
    createdAt: now.toISOString(),
    refund: null,
    cardPayment: null,
    cardRefundFailedAt: null,
    cancellation: null,
  }));
}
