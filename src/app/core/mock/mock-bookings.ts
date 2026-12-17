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
 * backend: unreviewed bookings expire at their start time, open confirmed ones complete 2 hours
 * after they end, and a barber's "upcoming bookings" are whatever is still pending / confirmed and
 * not over.
 */

/** Confirmed bookings left open are completed automatically this long after they end. */
export const AUTO_COMPLETE_AFTER_MINUTES = 120;

/** How long a PaymentRejected booking's slot is held for a new proof before it becomes Rejected. */
export const NEW_PROOF_WINDOW_MINUTES = 15;

/** A reject is always final once resubmitted this many times. */
export const MAX_PROOF_RESUBMITS = 2;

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
 * What the customer TRANSFERS: the subtotal minus the coupon and the points discount (0 = paid
 * fully with points).
 */
export function bookingTotal(b: MockBooking): number {
  return round2(bookingSubtotal(b) - b.couponDiscount - b.pointsDiscount);
}

/**
 * The refund of a booking that ended without a visit: the transferred money only. A booking paid
 * fully with points has nothing to give back (its points return automatically) → `null`.
 */
export function fullRefundOf(b: MockBooking): BookingRefund | null {
  const amount = bookingTotal(b);
  return amount > 0 ? { status: RefundStatus.Waiting, amount, feeAmount: null } : null;
}

/** Sum of the services' durations. */
export function bookingDuration(b: MockBooking): number {
  return b.items.reduce((sum, item) => sum + item.durationMinutes, 0);
}

/** Cairo wall clock of the end of the booking (`startAt` + the services' duration). */
export function bookingEndAt(b: MockBooking): string {
  return addMinutesToStartAt(b.startAt, bookingDuration(b)) ?? b.startAt;
}

/** Pending or confirmed. */
export function isOpenBooking(b: MockBooking): boolean {
  return b.status === BookingStatus.PendingReview || b.status === BookingStatus.Confirmed;
}

/** Pending / confirmed and not over yet. */
function isOpenAndNotEnded(b: MockBooking, now: Date): boolean {
  return isOpenBooking(b) && bookingEndAt(b) > cairoNow(now);
}

/**
 * Pending / confirmed and not over yet, OR a payment reject still holding its slot while the
 * customer may send a new proof — the bookings that keep a present barber from leaving and that
 * show under the Upcoming tab. NOT itself cancellable / reassignable — see {@link canCancelBooking}.
 */
export function isUpcomingBooking(b: MockBooking, now: Date): boolean {
  return isOpenAndNotEnded(b, now) || b.status === BookingStatus.PaymentRejected;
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
 * What the server allows: staff can cancel a pending / confirmed booking until it ends. Refused
 * (409) while PaymentRejected — the customer, not staff, decides the outcome during that window.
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
 * Marks a Card booking's refund as sent to the card — the automatic refund on cancel / no-show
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

/** Refund still owed — the "Waiting" counter and the "Refund sent" action. */
export function isRefundWaiting(b: MockBooking): boolean {
  return b.refund?.status === RefundStatus.Waiting;
}

/** Whole minutes the payment proof has been waiting for a review (0 or more). */
export function waitingMinutesOf(b: MockBooking, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(b.submittedAt).getTime()) / MINUTE));
}

/** Pending / confirmed bookings of one barber that haven't ended. */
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
 * Applies what the backend does on its own, in place:
 * - a booking nobody reviewed before its start time EXPIRES, and the customer is owed a full refund;
 * - a Confirmed booking left open is COMPLETED 2 hours after it ends;
 * - a PaymentRejected booking nobody sent a new proof for before its deadline becomes REJECTED.
 */
export function settleBookings(bookings: MockBooking[], now: Date): void {
  const clock = cairoNow(now);
  for (const b of bookings) {
    if (b.status === BookingStatus.PendingReview && b.startAt <= clock) {
      b.status = BookingStatus.Expired;
      b.refund = fullRefundOf(b);
    } else if (b.status === BookingStatus.Confirmed) {
      const done = addMinutesToStartAt(bookingEndAt(b), AUTO_COMPLETE_AFTER_MINUTES);
      if (done !== null && done <= clock) b.status = BookingStatus.Completed;
    } else if (b.status === BookingStatus.PaymentRejected) {
      if (b.newProofDeadlineAt !== null && b.newProofDeadlineAt <= clock) {
        b.status = BookingStatus.Rejected;
        b.newProofDeadlineAt = null;
      }
    }
  }
}

// ============================================================
// Payment proof (a generated "transfer receipt" image)
// ============================================================

const METHOD_LABEL: Record<PaymentMethod, string> = {
  [PaymentMethod.InstaPay]: "InstaPay transfer",
  [PaymentMethod.MobileWallet]: "Mobile wallet transfer",
  [PaymentMethod.Points]: "Points",
  [PaymentMethod.Card]: "Card payment",
};

const METHOD_COLOR: Record<PaymentMethod, string> = {
  [PaymentMethod.InstaPay]: "#0f766e",
  [PaymentMethod.MobileWallet]: "#b45309",
  [PaymentMethod.Points]: "#475569",
  [PaymentMethod.Card]: "#1d4ed8",
};

/**
 * A receipt-style image as a `data:` URL (works offline, no files to serve). The amount on it is the
 * amount due minus `proofShortfall`, so a "wrong amount" proof can be reviewed and rejected.
 * `null` for a booking paid fully with points or by card — there is no screenshot (a card booking is
 * confirmed by the payment itself, never by a reviewed proof).
 */
export function paymentProofUrl(b: MockBooking, branch: MockBranch | undefined): string | null {
  if (b.paymentMethod === PaymentMethod.Points || b.paymentMethod === PaymentMethod.Card) {
    return null;
  }
  if (!b.hasProofScreenshot) return null;
  const sent = bookingTotal(b) - b.proofShortfall;
  const slug = (branch?.nameEn ?? "branch").toLowerCase().replace(/[^a-z0-9]/g, "");
  const target =
    b.paymentMethod === PaymentMethod.InstaPay
      ? (branch?.instaPayAccount ?? `odel.${slug}@instapay`)
      : (branch?.walletNumber ?? "+201012345678");
  const reference = String(b.id * 7919).padStart(10, "0");
  const color = METHOD_COLOR[b.paymentMethod] ?? "#475569";
  const label = METHOD_LABEL[b.paymentMethod] ?? "Transfer";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="520" viewBox="0 0 360 520" font-family="Arial, sans-serif">
<rect width="360" height="520" fill="#f1f5f9"/>
<rect x="16" y="16" width="328" height="488" rx="16" fill="#ffffff"/>
<rect x="16" y="16" width="328" height="84" rx="16" fill="${color}"/>
<rect x="16" y="76" width="328" height="24" fill="${color}"/>
<text x="180" y="52" text-anchor="middle" font-size="18" font-weight="700" fill="#ffffff">${label}</text>
<text x="180" y="78" text-anchor="middle" font-size="13" fill="#ffffff" opacity="0.85">Transfer successful</text>
<text x="180" y="156" text-anchor="middle" font-size="13" fill="#64748b">Amount sent</text>
<text x="180" y="196" text-anchor="middle" font-size="36" font-weight="700" fill="#0f172a">EGP ${sent.toFixed(2)}</text>
<line x1="40" y1="228" x2="320" y2="228" stroke="#e2e8f0"/>
<text x="40" y="262" font-size="12" fill="#64748b">To</text>
<text x="40" y="284" font-size="15" font-weight="600" fill="#0f172a">${target}</text>
<text x="40" y="326" font-size="12" fill="#64748b">Reference</text>
<text x="40" y="348" font-size="15" font-weight="600" fill="#0f172a">${reference}</text>
<text x="40" y="390" font-size="12" fill="#64748b">Date</text>
<text x="40" y="412" font-size="15" font-weight="600" fill="#0f172a">${b.startAt.slice(0, 10)}</text>
<text x="180" y="468" text-anchor="middle" font-size="11" fill="#94a3b8">Sample receipt generated for the mock backend</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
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

/** Default text of a rejection (the customer sees it). */
const DEFAULT_REJECT_REASON = "The transferred amount doesn't match the booking total.";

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
  /** PendingReview: minutes since the proof was sent. */
  waiting?: number;
  /** Minutes since an admin approved it. */
  approvedAgo?: number;
  /** Minutes since an admin rejected it. */
  rejectedAgo?: number;
  reason?: string;
  /** Refund state for Cancelled / Expired / NoShow. */
  refund?: RefundStatus;
  /** The proof shows this much less than the total. */
  short?: number;
  /** Cancelled: the staff member who cancelled it (otherwise the customer did). */
  byBranch?: string;
  /** Points the customer used (a Points booking uses enough for the whole price). */
  points?: number;
  /** The seed coupon the customer used (its discount is worked out from the booking's subtotal). */
  coupon?: number;
  /** Card bookings only (`method: CARD`). Defaults to Paid. */
  cardStatus?: CardPaymentStatus;
  /** Card bookings with `cardStatus: RefundFailed` only — defaults to the contract's example message. */
  cardFailure?: string;
  /** How many times the customer has already resent proof (PendingReview / PaymentRejected only). */
  resubmits?: number;
  /** PaymentRejected only: minutes from now until the new-proof window closes. */
  deadlineIn?: number;
  /** InstaPay / wallet only: the customer sent sender details but no screenshot. */
  noScreenshot?: boolean;
}

const R = BookingType.Regular;
const V = BookingType.Vip;
const PR = BookingStatus.PendingReview;
const CF = BookingStatus.Confirmed;
const RJ = BookingStatus.Rejected;
const PRJ = BookingStatus.PaymentRejected;
const EX = BookingStatus.Expired;
const CP = BookingStatus.Completed;
const NS = BookingStatus.NoShow;
const CN = BookingStatus.Cancelled;
const INSTA = PaymentMethod.InstaPay;
const WALLET = PaymentMethod.MobileWallet;
const POINTS = PaymentMethod.Points;
const CARD = PaymentMethod.Card;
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
 * ONE booking per status, all in branch 1 (the one the pages open on), so every state is easy to
 * find, review and test. In id order (401 …):
 *
 * - 401 PendingReview — waiting 39 min for a review (late), starts in 90 min;
 * - 402 Confirmed (VIP) — approved today, starts in 2 hours;
 * - 403 Confirmed and Started — began 25 min ago;
 * - 404 Rejected — a proof for LESS than the total, rejected today;
 * - 405 Expired — nobody reviewed it; a full refund is owed;
 * - 406 Completed — earlier today;
 * - 407 NoShow — the price minus the fee is owed;
 * - 408 Cancelled by the customer — refund already sent;
 * - 409 Cancelled by the branch (VIP) — a full refund is owed;
 * - 410 PendingReview, paid fully with points — no screenshot, no money to give back;
 * - 411 Confirmed, with the SUMMER20 coupon and EGP 40 off with 400 points — the transfer is the rest;
 * - 412 Cancelled by the customer, paid fully with points — the points came back, no refund.
 * - 413 Confirmed, paid by Card — confirmed by the payment itself, no review needed;
 * - 414 Cancelled by the branch, paid by Card — the automatic refund FAILED (Paymob), the failed
 *   card refunds list and the "Retry refund" / "Refunded from Paymob" actions can be tried on it;
 * - 415 Missed, paid by Card — the automatic refund (minus the no-show fee) already SUCCEEDED.
 * - 416 PaymentRejected — asked for a new proof once already (resubmitted once), 9 minutes left to
 *   send another before it becomes Rejected on its own.
 *
 * (The three points bookings and the three card bookings are the only ones beyond "one per status".)
 *
 * The open ones (401-403) belong to the first and third barbers, so the second one has no upcoming
 * bookings and its attendance can be toggled freely. The other branches have no bookings.
 */
const SEED: ReadonlyArray<[number, SeedRow[]]> = [
  [
    1,
    [
      row(90, 0, R, PR, [1, 3], WALLET, 0, { waiting: 39 }),
      row(120, 2, V, CF, [1, 2], INSTA, 1, { approvedAgo: 100 }),
      row(-25, 2, R, CF, [1, 2], INSTA, 2),
      row(200, 1, R, RJ, [1], INSTA, 3, {
        rejectedAgo: 30,
        short: 60,
        reason: DEFAULT_REJECT_REASON,
      }),
      row("-2@13:00", 0, R, EX, [1], INSTA, 4, { refund: WAITING }),
      row(-150, 1, R, CP, [1], INSTA, 5),
      row(-300, 1, R, NS, [1], WALLET, 6, { refund: WAITING }),
      row("-1@15:00", 1, R, CN, [1], INSTA, 7, { refund: SENT }),
      row("-3@12:30", 1, V, CN, [1, 3], WALLET, 8, { refund: WAITING, byBranch: "Mona Ibrahim" }),
      row(30, 0, R, PR, [1], POINTS, 4, { waiting: 5 }),
      row(240, 0, R, CF, [1, 2], INSTA, 1, {
        approvedAgo: 40,
        points: 400,
        coupon: SEED_COUPON_SUMMER20,
      }),
      row("-1@17:00", 1, R, CN, [1], POINTS, 4),
      row(180, 2, R, CF, [1, 2], CARD, 2, { approvedAgo: 10 }),
      row("-2@11:00", 1, R, CN, [1], CARD, 5, {
        refund: WAITING,
        byBranch: "Mona Ibrahim",
        cardStatus: CARD_FAILED,
      }),
      row(-300, 1, R, NS, [1], CARD, 6, { refund: SENT, cardStatus: CARD_REFUNDED }),
      row(75, 2, R, PRJ, [1], WALLET, 7, {
        rejectedAgo: 6,
        reason: DEFAULT_REJECT_REASON,
        resubmits: 1,
        deadlineIn: 9,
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
      // what the customer transferred — a refund never gives back coupon or points money
      const total = round2(subtotal - couponDiscount - pointsDiscount);
      const ago = (minutes: number): string =>
        new Date(now.getTime() - minutes * MINUTE).toISOString();

      let refund: MockBooking["refund"] = null;
      if (seedRow.refund !== undefined) {
        const fee = seedRow.status === NS ? round2(total * 0.2) : null;
        refund = { status: seedRow.refund, amount: round2(total - (fee ?? 0)), feeAmount: fee };
      }

      const approved =
        seedRow.status === CF ||
        seedRow.status === CP ||
        seedRow.status === NS ||
        seedRow.status === CN;

      const isHome = seedRow.type === BookingType.Home;
      const homeSlot = isHome ? homeIndex++ % HOME_ADDRESSES.length : 0;

      const customer = customers[seedRow.customer % customers.length];
      const needsSenderDetails = seedRow.method === INSTA || seedRow.method === WALLET;
      const senderAccount = needsSenderDetails
        ? seedRow.method === INSTA
          ? `${customer.fullName.split(" ")[0].toLowerCase()}@instapay`
          : customer.phoneNumber
        : null;
      const senderPhone = needsSenderDetails ? customer.phoneNumber : null;

      let cardPayment: BookingCardPayment | null = null;
      let cardRefundFailedAt: string | null = null;
      if (seedRow.method === CARD) {
        const status = seedRow.cardStatus ?? CARD_PAID;
        const paidAt = ago((seedRow.approvedAgo ?? seedRow.rejectedAgo ?? 3 * DAY) + 20);
        cardPayment = {
          paymentId: nextCardPaymentId++,
          reference: `${bookingNumberOf(id)}-1`,
          transactionId: 280_000_000 + id * 37,
          cardBrand: id % 2 === 0 ? "Visa" : "Mastercard",
          cardLast4: id % 2 === 0 ? "4242" : "5100",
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
        proofShortfall: seedRow.short ?? 0,
        homeAddress: isHome ? HOME_ADDRESSES[homeSlot] : null,
        homeAddressNotes: isHome ? HOME_EXTRAS[homeSlot].notes : null,
        homeLocation: isHome ? HOME_EXTRAS[homeSlot].location : null,
        submittedAt:
          seedRow.waiting !== undefined
            ? ago(seedRow.waiting)
            : ago((seedRow.approvedAgo ?? seedRow.rejectedAgo ?? 3 * DAY) + 20),
        approvedAt: approved ? ago(seedRow.approvedAgo ?? 2 * DAY) : null,
        rejectedAt:
          seedRow.status === RJ || seedRow.status === PRJ
            ? ago(seedRow.rejectedAgo ?? 2 * DAY)
            : null,
        rejectionReason:
          seedRow.status === RJ || seedRow.status === PRJ
            ? (seedRow.reason ?? DEFAULT_REJECT_REASON)
            : null,
        senderAccount,
        senderPhone,
        proofResubmitCount: seedRow.resubmits ?? 0,
        newProofDeadlineAt:
          seedRow.status === PRJ ? cairoStartAt(seedRow.deadlineIn ?? 10, now) : null,
        hasProofScreenshot: !seedRow.noScreenshot,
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
    paymentMethod: PaymentMethod.InstaPay,
    couponId: null,
    couponCode: null,
    couponDiscount: 0,
    pointsUsed: 0,
    pointsDiscount: 0,
    proofShortfall: 0,
    homeAddress: null,
    homeAddressNotes: null,
    homeLocation: null,
    submittedAt: now.toISOString(),
    approvedAt: now.toISOString(),
    rejectedAt: null,
    rejectionReason: null,
    senderAccount: null,
    senderPhone: null,
    proofResubmitCount: 0,
    newProofDeadlineAt: null,
    hasProofScreenshot: true,
    refund: null,
    cardPayment: null,
    cardRefundFailedAt: null,
    cancellation: null,
  }));
}
