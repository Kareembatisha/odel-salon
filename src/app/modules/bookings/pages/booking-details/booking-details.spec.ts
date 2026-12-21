import { ComponentFixture, TestBed } from "@angular/core/testing";
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
  ParamMap,
} from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { BehaviorSubject, Observable, Subject, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { cairoNow } from "@shared/utils/booking-dates.util";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { AuthService } from "../../../auth/service/auth.service";
import { BARBER_REPOSITORY } from "../../../barbers/repository/barber.repository";
import { CARD_REFUND_REPOSITORY } from "../../../card-refunds/repository/card-refund.repository";
import {
  BookingDetails,
  BookingStatus,
  BookingType,
  CancelReason,
  CardPaymentStatus,
  PaymentMethod,
  RefundStatus,
} from "../../model/booking.model";
import { BOOKING_REPOSITORY } from "../../repository/booking.repository";
import { BookingDetailsPage } from "./booking-details";

const plain = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function details(over: Partial<BookingDetails> = {}): BookingDetails {
  return {
    id: 482,
    bookingNumber: "OD-000482",
    status: BookingStatus.Confirmed,
    isInProgress: true,
    type: BookingType.Vip,
    startAt: "2026-11-13T19:00:00",
    startedAt: null,
    durationMinutes: 50,
    barber: { id: 7, fullName: "Karim Adel", averageRating: 4.9 },
    chair: { id: 3, name: "VIP 1" },
    branch: { id: 1, nameAr: "مدينة نصر", nameEn: "Nasr City" },
    homeAddress: null,
    homeAddressNotes: null,
    homeLocation: null,
    items: [
      { nameAr: "قص شعر", nameEn: "Haircut", durationMinutes: 30, price: 200 },
      { nameAr: "تحديد لحية", nameEn: "Beard trim", durationMinutes: 20, price: 140 },
    ],
    payment: {
      method: PaymentMethod.InstaPay,
      totalPrice: 340,
      subtotal: 340,
      couponCode: null,
      couponDiscount: 0,
      pointsUsed: 0,
      pointsDiscount: 0,
      card: null,
      proofUrl: null,
      senderAccount: null,
      senderPhone: null,
      proofResubmitCount: 0,
      newProofDeadlineAt: null,
    },
    customer: {
      fullName: "Ahmed Hassan",
      phoneNumber: "+201001234567",
      id: 1203,
      visitsCount: 12,
      noShowCount: 1,
    },
    refund: null,
    cancellation: null,
    rejectionReason: null,
    actions: {
      canComplete: true,
      canStart: false,
      canNoShow: true,
      canMarkRefunded: false,
      canRetryCardRefund: false,
      canMarkCardRefunded: false,
      canCancel: false,
      canReassign: false,
      canRequestNewProof: false,
    },
    ...over,
  };
}

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

class FakeRepo {
  reads: number[] = [];
  completes: number[] = [];
  starts: number[] = [];
  noShows: number[] = [];
  refunds: number[] = [];
  cancels: Array<{ id: number; reason: string }> = [];
  reassigns: Array<{ id: number; barberId: number }> = [];
  read: () => Observable<ApiResponse<BookingDetails>> = () => of(ok(details()));
  complete: () => Observable<ApiResponse<null>> = () => of(ok(null));
  start: () => Observable<ApiResponse<null>> = () => of(ok(null));
  noShow: () => Observable<ApiResponse<null>> = () => of(ok(null));
  refund: () => Observable<ApiResponse<null>> = () => of(ok(null));
  cancel: () => Observable<ApiResponse<null>> = () => of(ok(null));
  reassign: () => Observable<ApiResponse<null>> = () => of(ok(null));
  markRefunded(id: number) {
    this.refunds.push(id);
    return this.refund();
  }
  markNoShow(id: number) {
    this.noShows.push(id);
    return this.noShow();
  }
  cancelBooking(id: number, reason: string) {
    this.cancels.push({ id, reason });
    return this.cancel();
  }
  reassignBarber(id: number, barberId: number) {
    this.reassigns.push({ id, barberId });
    return this.reassign();
  }
  getBookingById(id: number) {
    this.reads.push(id);
    return this.read();
  }
  startBooking(id: number) {
    this.starts.push(id);
    return this.start();
  }
  completeBooking(id: number) {
    this.completes.push(id);
    return this.complete();
  }
}

describe("BookingDetailsPage", () => {
  let repo: FakeRepo;
  let fixture: ComponentFixture<BookingDetailsPage>;
  let granted: string[];
  let routeId: string;
  let params: BehaviorSubject<ParamMap>;
  let success: ReturnType<typeof vi.fn>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => plain(el().textContent);
  const stage = () => el().querySelector(".stage")!;
  /** The buttons next to the booking number (the "..." menu apart). */
  const buttons = () =>
    Array.from(stage().querySelectorAll<HTMLButtonElement>(".stage__actions > app-button button"));
  const buttonLabels = () => buttons().map((b) => plain(b.textContent));
  const button = (label: string) => buttons().find((b) => plain(b.textContent) === label);
  /** "Refund sent" — in the alert that says what is owed. */
  const refundBtn = () => alert()?.querySelector("button");
  const trigger = () =>
    stage().querySelector<HTMLButtonElement>("app-action-menu button[aria-haspopup]");
  const menuEntries = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
  const openMenu = () => {
    trigger()!.click();
    fixture.detectChanges();
  };
  /** An entry of the "More actions" menu (opens it when it is closed). */
  const menuItem = (label: string) => {
    if (!menuEntries().length && trigger()) openMenu();
    return menuEntries().find((b) => plain(b.textContent) === label);
  };
  const menuLabels = () => {
    if (!menuEntries().length && trigger()) openMenu();
    return menuEntries().map((b) => plain(b.textContent));
  };
  const dialog = () => el().querySelector<HTMLElement>('[role="alertdialog"]');
  const dialogButtons = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('[role="alertdialog"] app-button button'));
  const dialogOf = () => el().querySelector<HTMLElement>('[role="dialog"]');
  const dialogActions = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('[role="dialog"] .dialog__actions button'));
  const typeReason = (value: string) => {
    const box = el().querySelector<HTMLTextAreaElement>("textarea")!;
    box.value = value;
    box.dispatchEvent(new Event("input"));
    fixture.detectChanges();
  };
  const alert = () => el().querySelector("app-status-banner");
  /** Every line of the schedule / location block. */
  const slot = (name: "time" | "place") =>
    Array.from(el().querySelector(`.slot--${name}`)!.children).map((c) => plain(c.textContent));
  /** "Confirmed: current" for every step. */
  const steps = () =>
    Array.from(el().querySelectorAll(".steps__item")).map((li) => {
      const state = /steps__item--(\w+)/.exec(li.className)?.[1];
      return `${plain(li.textContent)}: ${state}`;
    });
  const card: NonNullable<BookingDetails["payment"]["card"]> = {
    paymentId: 91,
    reference: "OD-000482-1",
    transactionId: 555,
    cardBrand: "Visa",
    cardLast4: "4242",
    paidAt: "2026-11-12T09:00:00Z",
    status: CardPaymentStatus.Paid,
    refundAmount: 340,
    refundedAt: null,
    failureMessage: null,
  };
  const noActions = {
    canComplete: false,
    canStart: false,
    canNoShow: false,
    canMarkRefunded: false,
    canRetryCardRefund: false,
    canMarkCardRefunded: false,
    canCancel: false,
    canReassign: false,
    canRequestNewProof: false,
  };

  async function open() {
    fixture = TestBed.createComponent(BookingDetailsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const read = (over: Partial<BookingDetails>) => (repo.read = () => of(ok(details(over))));

  beforeEach(() => {
    repo = new FakeRepo();
    granted = ["Booking.View", "Booking.Manage", "Customer.View"];
    routeId = "482";
    success = vi.fn();

    TestBed.configureTestingModule({
      imports: [BookingDetailsPage, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: BOOKING_REPOSITORY, useValue: repo },
        {
          provide: CARD_REFUND_REPOSITORY,
          useValue: { retryCardRefund: vi.fn(), markCardRefunded: vi.fn() },
        },
        {
          provide: BARBER_REPOSITORY,
          useValue: {
            getBarbers: () =>
              of(
                ok([
                  { id: 7, fullName: "Karim Adel", branchId: 1 },
                  { id: 8, fullName: "Youssef Samir", branchId: 1 },
                ]),
              ),
          },
        },
        { provide: AuthService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
        { provide: NotificationService, useValue: { success, warning: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            get paramMap() {
              params = new BehaviorSubject(convertToParamMap({ id: routeId }));
              return params;
            },
          },
        },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.setTranslation("ar", ar);
    translate.use("en");
  });

  afterEach(() => {
    localStorage.removeItem("odl_lang");
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  describe("top bar and stage", () => {
    it("loads the other booking when the route moves to it", async () => {
      await open();

      params.next(convertToParamMap({ id: "483" }));

      expect(repo.reads).toEqual([482, 483]);
    });

    it("reads the booking from the route and shows its number, status, type and date", async () => {
      await open();

      expect(repo.reads).toEqual([482]);
      expect(plain(stage().querySelector("h1")?.textContent)).toBe("OD-000482");
      expect(plain(stage().querySelector(".stage__status")?.textContent)).toBe("Started");
      expect(plain(stage().querySelector(".stage__type")?.textContent)).toBe("VIP");
    });

    it("puts the booking number in the breadcrumb", async () => {
      const set = vi.spyOn(TestBed.inject(BreadcrumbService), "setBreadcrumbs");
      await open();

      expect(set).toHaveBeenCalledWith([
        { label: "LAYOUT.NAV.BOOKINGS", route: "/main/bookings" },
        { label: "OD-000482" },
      ]);
    });

    it("shows the type badge for every type, Regular included", async () => {
      await open();
      expect(stage().querySelector(".stage__type .badge--vip")).not.toBeNull();

      read({ type: BookingType.Regular });
      await open();
      expect(plain(stage().querySelector(".stage__type")?.textContent)).toBe("Regular");
    });
  });

  describe("schedule and barber", () => {
    it("says when, for how long, and who does it", async () => {
      await open();

      expect(slot("time")).toEqual([
        "Schedule",
        "Friday, Nov 13 · 7:00 PM – 7:50 PM",
        "50 min total duration",
      ]);
      expect(plain(el().querySelector(".barber .person__name")?.textContent)).toBe("Karim Adel");
      expect(plain(el().querySelector(".barber .person__rating")?.textContent)).toBe("Rating4.9");
    });

    it("says Today for a booking of today (Cairo)", async () => {
      read({ startAt: `${cairoNow().slice(0, 10)}T19:00:00` });
      await open();

      expect(slot("time")[1]).toBe("Today · 7:00 PM – 7:50 PM");
    });

    it("invents no rating for a barber without reviews", async () => {
      read({ barber: { id: 7, fullName: "Karim Adel", averageRating: null } });
      await open();

      expect(el().querySelector(".barber .person__rating")).toBeNull();
    });
  });

  describe("progress", () => {
    const at = (status: BookingStatus, inProgress = false) =>
      read({ status, isInProgress: inProgress, actions: noActions });

    it("marks the step the booking is at, and the ones before it", async () => {
      at(BookingStatus.Confirmed, true); // Started
      await open();

      expect(steps()).toEqual([
        "Payment review: done",
        "Confirmed: done",
        "In progress: current",
        "Completed: todo",
      ]);
      expect(plain(el().querySelector('.steps [aria-current="step"]')?.textContent)).toBe(
        "In progress",
      );
    });

    it("starts at the first step, then waits at Confirmed until the session starts", async () => {
      at(BookingStatus.PendingReview);
      await open();
      expect(steps()[0]).toBe("Payment review: current");

      at(BookingStatus.Confirmed, false);
      await open();
      expect(steps()[1]).toBe("Confirmed: current");
    });

    it("finishes at Completed", async () => {
      at(BookingStatus.Completed);
      await open();

      expect(steps()).toEqual([
        "Payment review: done",
        "Confirmed: done",
        "In progress: done",
        "Completed: finished",
      ]);
    });

    it("has no review step for a card payment: the payment itself confirms the booking", async () => {
      read({
        isInProgress: false,
        payment: { ...details().payment, method: PaymentMethod.Card, card },
        actions: noActions,
      });
      await open();

      expect(steps()).toEqual(["Confirmed: current", "In progress: todo", "Completed: todo"]);
    });

    it("has no steps (an alert instead) when the booking ended another way", async () => {
      for (const status of [BookingStatus.Rejected, BookingStatus.Expired, BookingStatus.NoShow]) {
        at(status);
        await open();
        expect(el().querySelector(".steps"), String(status)).toBeNull();
        expect(alert(), String(status)).not.toBeNull();
      }
    });

    it("has no alert while the booking is running its course", async () => {
      await open();

      expect(alert()).toBeNull();
    });
  });

  describe("alert, cancellation and refund", () => {
    const cancelled = (over: Partial<BookingDetails> = {}) =>
      read({
        status: BookingStatus.Cancelled,
        isInProgress: false,
        refund: { status: RefundStatus.Waiting, amount: 340, feeAmount: null },
        cancellation: {
          // Real UTC instant (see formatCairoDateTime's doc comment) — the trailing
          // "Z" is required so `new Date(...)` reads it as UTC regardless of the
          // machine running the test, instead of as that machine's local time.
          cancelledAt: "2026-11-20T15:30:00Z",
          cancelledByBranch: true,
          cancelledByName: "Mona Ibrahim",
          reason: null,
          note: "The barber is sick and no other barber is available",
        },
        actions: noActions,
        ...over,
      });
    const title = () => plain(alert()!.querySelector(".banner__title")?.textContent);
    const rows = () =>
      Array.from(alert()!.querySelectorAll(".alert__rows > div")).map(
        (r) =>
          `${plain(r.querySelector("dt")?.textContent)}: ${plain(r.querySelector("dd")?.textContent)}`,
      );

    it("a branch cancellation says who, when, why and what is owed", async () => {
      cancelled();
      await open();

      expect(title()).toBe("Cancelled by the branch · Mona Ibrahim");
      expect(rows()).toEqual([
        "Cancelled on: Nov 20, 2026, 5:30 PM", // UTC 15:30 → Cairo
        "Note: The barber is sick and no other barber is available",
        "Refund waiting: EGP 340",
      ]);
    });

    it("a customer cancellation shows the reason they picked, or none", async () => {
      const byCustomer = (reason: CancelReason | null) =>
        cancelled({
          refund: null,
          cancellation: {
            cancelledAt: "2026-11-12T09:00:00Z",
            cancelledByBranch: false,
            cancelledByName: null,
            reason,
            note: null,
          },
        });
      byCustomer(CancelReason.WantAnotherTime);
      await open();
      expect(title()).toBe("Cancelled by the customer");
      expect(rows()[1]).toBe("Reason: Wants another time");

      byCustomer(null);
      await open();
      expect(rows()).toHaveLength(1);
    });

    it("a missed booking shows the refund with the fee that was taken off", async () => {
      read({
        status: BookingStatus.NoShow,
        isInProgress: false,
        refund: { status: RefundStatus.Waiting, amount: 280, feeAmount: 70 },
        actions: noActions,
      });
      await open();

      expect(title()).toBe("Marked as missed");
      expect(rows()).toEqual(["Refund waiting: EGP 280 (Missed-booking fee: EGP 70)"]);
    });

    it("a rejected booking shows the reason the customer saw, and no refund", async () => {
      read({
        status: BookingStatus.Rejected,
        isInProgress: false,
        rejectionReason: "The amount doesn't match",
        actions: noActions,
      });
      await open();

      expect(title()).toBe("Payment rejected");
      expect(rows()).toEqual(["Reason given to the customer: The amount doesn't match"]);
    });

    it("says an unreviewed booking expired", async () => {
      read({ status: BookingStatus.Expired, isInProgress: false, actions: noActions });
      await open();

      expect(title()).toBe("Expired");
    });
  });

  describe("services & payment", () => {
    const items = () =>
      Array.from(el().querySelectorAll(".ledger__item")).map((r) => [
        plain(r.querySelector(".ledger__name")?.textContent),
        plain(r.querySelector(".ledger__sub")?.textContent),
        plain(r.querySelector(".ledger__price")?.textContent),
      ]);
    const totals = () =>
      Array.from(el().querySelectorAll(".totals__row")).map((r) =>
        Array.from(r.children)
          .map((c) => plain(c.textContent))
          .join(" | "),
      );
    const note = () => plain(el().querySelector(".points-note")?.textContent);
    const pay = (over: Partial<BookingDetails["payment"]>) => ({ ...details().payment, ...over });

    it("lists each service with its other name, duration and price", async () => {
      await open();

      expect(plain(el().querySelector(".ledger__count")?.textContent)).toBe("2 services");
      expect(items()).toEqual([
        ["Haircut", "قص شعر·30 min", "EGP 200"],
        ["Beard trim", "تحديد لحية·20 min", "EGP 140"],
      ]);
    });

    it("keeps the totals out of the part that scrolls, which the keyboard can reach", async () => {
      await open();
      const list = el().querySelector(".ledger__items")!;

      expect(list.getAttribute("tabindex")).toBe("0");
      expect(list.getAttribute("aria-label")).toBe("Services of this booking");
      expect(list.contains(el().querySelector(".totals"))).toBe(false);
    });

    it("sums up the subtotal and the total with the payment method", async () => {
      await open();

      expect(totals()).toEqual(["Subtotal | EGP 340", "Total paid InstaPay | EGP 340"]);
    });

    it("says only Total while the payment wasn't accepted", async () => {
      for (const status of [
        BookingStatus.PendingReview,
        BookingStatus.PaymentRejected,
        BookingStatus.Rejected,
        BookingStatus.Expired,
      ]) {
        read({ status, isInProgress: false, actions: noActions });
        await open();
        expect(totals().at(-1), String(status)).toBe("Total InstaPay | EGP 340");
      }
    });

    it("shows the coupon (with its code), then the points, then the total after both", async () => {
      read({
        payment: pay({
          totalPrice: 250,
          couponCode: "SUMMER20",
          couponDiscount: 50,
          pointsUsed: 400,
          pointsDiscount: 40,
        }),
      });
      await open();

      expect(totals()).toEqual([
        "Subtotal | EGP 340",
        "Coupon (SUMMER20) | −EGP 50",
        "Loyalty points (400) | −EGP 40",
        "Total paid InstaPay | EGP 250",
      ]);
    });

    it("a booking paid fully with points has nothing left to pay", async () => {
      read({
        payment: pay({
          method: PaymentMethod.Points,
          totalPrice: 0,
          pointsUsed: 3400,
          pointsDiscount: 340,
        }),
      });
      await open();

      expect(totals().slice(1)).toEqual([
        "Loyalty points (3,400) | −EGP 340",
        "Total paid Points | EGP 0",
      ]);
    });

    it("says what happened to the points of a booking that ended without a visit", async () => {
      const payment = pay({ totalPrice: 300, pointsUsed: 400, pointsDiscount: 40 });
      read({ status: BookingStatus.Rejected, payment });
      await open();
      expect(note()).toBe("400 points were returned to the customer automatically.");

      read({ status: BookingStatus.NoShow, payment });
      await open();
      expect(note()).toContain("a missed booking keeps");

      read({ status: BookingStatus.Rejected });
      await open();
      expect(el().querySelector(".points-note")).toBeNull();
    });

    it("copes with a large number of services and with none", async () => {
      read({
        items: Array.from({ length: 40 }, (_, i) => ({
          nameAr: `خدمة ${i}`,
          nameEn: `Service ${i}`,
          durationMinutes: 10,
          price: 10,
        })),
      });
      await open();
      expect(items()).toHaveLength(40);

      read({ items: [] });
      await open();
      expect(plain(el().querySelector(".ledger__empty")?.textContent)).toBe(
        "No services in this booking.",
      );
    });
  });

  describe("payment check", () => {
    const transfer = () => el().querySelector(".transfer");
    const proof = {
      ...details().payment,
      senderAccount: "ahmed@instapay",
      senderPhone: "+201001234567",
      proofUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
    };

    it("shows who sent the money, and opens the receipt on demand", async () => {
      read({ payment: proof });
      await open();

      expect(plain(transfer()!.querySelector("h2")?.textContent)).toBe("InstaPay transfer");
      expect(plain(transfer()!.querySelector(".badge")?.textContent)).toBe("Verified");
      expect(plain(transfer()!.textContent)).toContain("ahmed@instapay");
      expect(transfer()!.querySelector("img")).toBeNull();

      transfer()!.querySelector("button")!.click();
      fixture.detectChanges();
      expect(transfer()!.querySelector("img")?.getAttribute("src")).toBe(proof.proofUrl);
      expect(transfer()!.querySelector("button")?.getAttribute("aria-expanded")).toBe("true");
    });

    it("never calls a transfer verified before its review, nor guesses for a cancelled one", async () => {
      for (const [status, label] of [
        [BookingStatus.PendingReview, "Waiting for review"],
        [BookingStatus.Rejected, "Rejected"],
        [BookingStatus.PaymentRejected, "Rejected"],
        [BookingStatus.Expired, "Not reviewed"],
        [BookingStatus.Cancelled, ""],
      ] as Array<[BookingStatus, string]>) {
        read({ status, isInProgress: false, payment: proof, actions: noActions });
        await open();
        expect(plain(transfer()!.querySelector(".badge")?.textContent), label).toBe(label);
      }
    });

    it("says so when the customer sent no screenshot", async () => {
      read({ payment: { ...proof, proofUrl: null } });
      await open();

      expect(transfer()!.querySelector("button")).toBeNull();
      expect(plain(transfer()!.textContent)).toContain("no screenshot");
    });

    it("has no transfer card when there is nothing to check", async () => {
      await open();

      expect(transfer()).toBeNull();
    });

    it("a failed card refund says why, and offers what the server allows", async () => {
      read({
        status: BookingStatus.Cancelled,
        isInProgress: false,
        payment: {
          ...details().payment,
          method: PaymentMethod.Card,
          card: {
            ...card,
            status: CardPaymentStatus.RefundFailed,
            failureMessage: "Paymob refused the refund",
          },
        },
        actions: { ...noActions, canRetryCardRefund: true, canMarkCardRefunded: true },
      });
      await open();
      const section = el().querySelector(".card-payment")!;

      expect(plain(section.querySelector(".failure")?.textContent)).toBe(
        "Paymob refused the refund",
      );
      expect(section.querySelectorAll("button")).toHaveLength(2);
    });
  });

  describe("customer", () => {
    const widths = () =>
      [".reliability__kept", ".reliability__missed"].map((s) =>
        Math.round(parseFloat(el().querySelector<HTMLElement>(s)!.style.width)),
      );

    it("shows who it is, the phone left-to-right, and how well they show up", async () => {
      await open();

      expect(plain(el().querySelector(".customer__name")?.textContent)).toBe("Ahmed Hassan");
      expect(el().querySelector(".customer__phone")?.getAttribute("dir")).toBe("ltr");
      expect(plain(el().querySelector(".reliability__value")?.textContent)).toBe(
        "12 visits · 1 missed",
      );
      expect(widths()).toEqual([92, 8]);
    });

    it("is all green without a miss, and empty for a new customer", async () => {
      read({ customer: { ...details().customer, noShowCount: 0 } });
      await open();
      expect(widths()).toEqual([100, 0]);

      read({ customer: { ...details().customer, visitsCount: 0, noShowCount: 0 } });
      await open();
      expect(widths()).toEqual([0, 0]);
    });

    it("offers Call as a real tel: link and the profile as a link to the customer", async () => {
      await open();

      expect(el().querySelector(".customer__call a")?.getAttribute("href")).toBe(
        "tel:+201001234567",
      );
      expect(el().querySelector(".profile a")?.getAttribute("href")).toBe("/main/customers/1203");
    });

    it("hides the profile link without Customer.View", async () => {
      granted = ["Booking.View", "Booking.Manage"];
      await open();

      expect(el().querySelector(".profile")).toBeNull();
      expect(el().querySelector(".customer__call")).not.toBeNull();
    });
  });

  describe("location", () => {
    it("names the branch and the chair", async () => {
      await open();

      expect(slot("place")).toEqual(["Branch", "Nasr City", "Chair VIP 1"]);
      expect(el().querySelector(".home")).toBeNull();
    });

    it("shows the address instead of a chair for a Home booking", async () => {
      read({ type: BookingType.Home, chair: null, homeAddress: "14 Al Nozha St, Heliopolis" });
      await open();

      expect(slot("place")).toEqual(["Branch", "Nasr City", "Home"]);
      expect(plain(el().querySelector(".home__address")?.textContent)).toBe(
        "14 Al Nozha St, Heliopolis",
      );
    });

    it("shows the notes for the barber and a Maps link that opens the pin in a new tab", async () => {
      read({
        type: BookingType.Home,
        chair: null,
        homeAddress: "Nasr City, 7th District · Abbas El Akkad · Bldg 12, Floor 4, Apt 8",
        homeAddressNotes: "Ring the bell twice",
        homeLocation: { latitude: 30.0561, longitude: 31.3439 },
      });
      await open();

      expect(plain(el().querySelector(".home__notes")?.textContent)).toBe("Ring the bell twice");
      const map = el().querySelector<HTMLAnchorElement>(".home a")!;
      expect(map.getAttribute("href")).toBe("https://maps.google.com/?q=30.0561,31.3439");
      expect(map.getAttribute("target")).toBe("_blank");
      expect(map.getAttribute("rel")).toContain("noopener");
    });

    it("keeps the address in the customer's own direction", async () => {
      read({ type: BookingType.Home, chair: null, homeAddress: "مدينة نصر · عباس العقاد" });
      await open();

      expect(el().querySelector(".home__address")?.getAttribute("dir")).toBe("auto");
    });

    it("says there is no pin, and hides empty notes, when the customer sent neither", async () => {
      read({ type: BookingType.Home, chair: null, homeAddress: "Marriott Cairo · Room 1204" });
      await open();

      expect(el().querySelector(".home__notes")).toBeNull();
      expect(el().querySelector(".home a")).toBeNull();
      expect(el().querySelector(".home__nopin")).not.toBeNull();
    });
  });

  describe("links to the other screens", () => {
    const links = () =>
      Array.from(el().querySelectorAll("a.link")).map(
        (a) => `${plain(a.textContent)} → ${a.getAttribute("href")}`,
      );

    it("opens the branch, its chairs and barbers, the customer, and calls the phone", async () => {
      granted = [...granted, "Branch.View", "Chair.View", "Barber.View"];
      await open();

      expect(links()).toEqual([
        "Nasr City → /main/branches/1",
        "Chair VIP 1 → /main/chairs?branchId=1",
        "Karim Adel → /main/barbers?branchId=1",
        "Ahmed Hassan → /main/customers/1203",
        "+201001234567 → tel:+201001234567",
      ]);
    });

    it("keeps plain text for what the user may not open", async () => {
      granted = ["Booking.View"];
      await open();

      expect(links()).toEqual(["+201001234567 → tel:+201001234567"]);
      expect(slot("place")).toEqual(["Branch", "Nasr City", "Chair VIP 1"]);
      expect(plain(el().querySelector(".barber .person__name")?.textContent)).toBe("Karim Adel");
    });

    it("a home visit has no chair to open", async () => {
      granted = [...granted, "Chair.View"];
      read({ type: BookingType.Home, chair: null, homeAddress: "Maadi" });
      await open();

      expect(el().querySelector('a[href^="/main/chairs"]')).toBeNull();
    });
  });

  describe("the actions", () => {
    const everything = {
      ...noActions,
      canComplete: true,
      canStart: true,
      canNoShow: true,
      canCancel: true,
      canReassign: true,
    };

    it("the everyday ones are buttons; only Cancel sits behind the menu", async () => {
      read({ actions: everything });
      await open();

      expect(buttonLabels()).toEqual([
        "Start session",
        "End session",
        "Change barber",
        "Mark as missed",
      ]);
      expect(menuLabels()).toEqual(["Cancel booking"]);
      expect(menuEntries()[0].classList.contains("menu__item--danger")).toBe(true);
      expect(trigger()?.getAttribute("aria-label")).toBe("More actions");
    });

    it("has one primary button: Start, or End once there is nothing to start", async () => {
      const primary = () =>
        Array.from(stage().querySelectorAll(".btn--primary")).map((b) => plain(b.textContent));
      read({ actions: everything });
      await open();
      expect(primary()).toEqual(["Start session"]);

      read({ actions: { ...everything, canStart: false } });
      await open();
      expect(primary()).toEqual(["End session"]);
    });

    it("shows only what the server allows", async () => {
      read({ isInProgress: false, actions: { ...noActions, canCancel: true, canReassign: true } });
      await open();

      expect(buttonLabels()).toEqual(["Change barber"]);
    });

    it("a booking waiting for its payment review links to the review queue", async () => {
      read({ status: BookingStatus.PendingReview, isInProgress: false, actions: noActions });
      await open();
      expect(stage().querySelector(".stage__actions a")).toBeNull(); // no Booking.Review

      granted = [...granted, "Booking.Review"];
      await open();
      const link = stage().querySelector(".stage__actions a");
      expect(plain(link?.textContent)).toBe("Review payment");
      expect(link?.getAttribute("href")).toBe("/main/bookings/payment-reviews");
    });

    it("has nothing to do on a finished booking, nor without Booking.Manage", async () => {
      read({ status: BookingStatus.Completed, isInProgress: false, actions: noActions });
      await open();
      expect(trigger()).toBeNull();
      expect(buttonLabels()).toEqual([]);

      granted = ["Booking.View"];
      read({ actions: everything });
      await open();
      expect(trigger()).toBeNull();
      expect(buttonLabels()).toEqual([]);
    });

    it("the menu closes after an entry is chosen", async () => {
      read({ actions: { ...noActions, canCancel: true } });
      await open();

      menuItem("Cancel booking")!.click();
      fixture.detectChanges();

      expect(menuEntries()).toHaveLength(0);
      expect(dialogOf()).not.toBeNull();
    });
  });

  describe("Start session", () => {
    const startable = () =>
      read({
        isInProgress: false,
        actions: { ...noActions, canStart: true, canComplete: false, canNoShow: false },
      });
    const startButton = () => button("Start session");

    it("shows a primary Start session button only when the server allows it", async () => {
      startable();
      await open();
      expect(startButton()).toBeDefined();
    });

    it("has no Start session when the server doesn't allow it", async () => {
      read({ actions: { ...noActions, canComplete: true, canNoShow: true } });
      await open();
      expect(startButton()).toBeUndefined();
    });

    it("has no Start session for a user who can't manage bookings", async () => {
      startable();
      granted = ["Booking.View"];
      await open();
      expect(startButton()).toBeUndefined();
    });

    it("asks first, then starts the session, toasts and re-reads the booking", async () => {
      startable();
      await open();

      startButton()!.click();
      fixture.detectChanges();
      expect(plain(dialog()!.querySelector("h2")?.textContent)).toBe("Start this session?");
      expect(repo.starts).toEqual([]);

      dialogButtons()[1].click();
      await settle();

      expect(repo.starts).toEqual([482]);
      expect(repo.reads).toEqual([482, 482]);
      expect(success).toHaveBeenCalledWith("BOOKINGS.SESSION_STARTED");
      expect(dialog()).toBeNull();
    });

    it("starts nothing when the dialog is dismissed", async () => {
      startable();
      await open();
      startButton()!.click();
      fixture.detectChanges();

      dialogButtons()[0].click();
      fixture.detectChanges();

      expect(dialog()).toBeNull();
      expect(repo.starts).toEqual([]);
    });

    it("re-reads after a refusal (409): what was on screen is out of date", async () => {
      startable();
      await open();
      repo.start = () => throwError(() => ({ status: 409 }));
      startButton()!.click();
      fixture.detectChanges();

      dialogButtons()[1].click();
      await settle();

      expect(success).not.toHaveBeenCalled();
      expect(repo.reads).toEqual([482, 482]);
    });

    it("once started, End session stays and No-show is gone", async () => {
      read({
        startedAt: "2026-11-13T19:02:00",
        actions: { ...noActions, canStart: false, canComplete: true, canNoShow: false },
      });
      await open();

      expect(buttonLabels()).toEqual(["End session"]);
      expect(startButton()).toBeUndefined();
    });
  });

  describe("End session", () => {
    it("asks first, then ends the session, toasts and re-reads the booking", async () => {
      await open();

      button("End session")!.click();
      fixture.detectChanges();
      expect(plain(dialog()!.querySelector("h2")?.textContent)).toBe("End this session?");
      expect(repo.completes).toEqual([]);

      dialogButtons()[1].click();
      await settle();

      expect(repo.completes).toEqual([482]);
      expect(repo.reads).toEqual([482, 482]);
      expect(success).toHaveBeenCalledWith("BOOKINGS.SESSION_ENDED");
      expect(dialog()).toBeNull();
    });

    it("keeps the booking when the dialog is dismissed", async () => {
      await open();
      button("End session")!.click();
      fixture.detectChanges();

      dialogButtons()[0].click();
      fixture.detectChanges();

      expect(dialog()).toBeNull();
      expect(repo.completes).toEqual([]);
    });

    it("re-reads after a failure too (409): what was on screen is out of date", async () => {
      await open();
      repo.complete = () => throwError(() => ({ status: 409 }));
      button("End session")!.click();
      fixture.detectChanges();

      dialogButtons()[1].click();
      await settle();

      expect(success).not.toHaveBeenCalled();
      expect(repo.reads).toEqual([482, 482]);
    });
  });

  describe("mark as missed", () => {
    beforeEach(() =>
      read({ actions: { ...noActions, canComplete: true, canStart: false, canNoShow: true } }),
    );

    it("asks first, then marks it missed and re-reads", async () => {
      await open();
      button("Mark as missed")!.click();
      fixture.detectChanges();

      expect(plain(dialog()!.querySelector("h2")?.textContent)).toBe("Mark as missed?");
      expect(repo.noShows).toEqual([]);

      dialogButtons()[1].click();
      await settle();

      expect(repo.noShows).toEqual([482]);
      expect(repo.reads).toEqual([482, 482]);
      expect(success).toHaveBeenCalledWith("BOOKINGS.MARKED_NO_SHOW");
      expect(dialog()).toBeNull();
    });

    it("re-reads after a failure too (409)", async () => {
      await open();
      repo.noShow = () => throwError(() => ({ status: 409 }));
      button("Mark as missed")!.click();
      fixture.detectChanges();

      dialogButtons()[1].click();
      await settle();

      expect(success).not.toHaveBeenCalled();
      expect(repo.reads).toEqual([482, 482]);
    });
  });

  describe("cancel booking", () => {
    beforeEach(() =>
      read({
        status: BookingStatus.PendingReview,
        isInProgress: false,
        actions: { ...noActions, canCancel: true },
      }),
    );

    it("needs a reason, then cancels with it and re-reads", async () => {
      await open();
      menuItem("Cancel booking")!.click();
      fixture.detectChanges();
      expect(plain(dialogOf()!.querySelector("h2")?.textContent)).toBe("Cancel this booking?");

      dialogActions()[1].click(); // no reason yet
      fixture.detectChanges();
      expect(repo.cancels).toEqual([]);

      typeReason("  The barber is sick  ");
      dialogActions()[1].click();
      await settle();

      expect(repo.cancels).toEqual([{ id: 482, reason: "The barber is sick" }]);
      expect(repo.reads).toEqual([482, 482]);
      expect(success).toHaveBeenCalledWith("BOOKINGS.CANCELLED");
      expect(dialogOf()).toBeNull();
    });

    it("keeps the booking when the dialog is dismissed", async () => {
      await open();
      menuItem("Cancel booking")!.click();
      fixture.detectChanges();

      dialogActions()[0].click(); // Keep booking
      fixture.detectChanges();

      expect(dialogOf()).toBeNull();
      expect(repo.cancels).toEqual([]);
    });
  });

  describe("change barber", () => {
    beforeEach(() =>
      read({
        status: BookingStatus.PendingReview,
        isInProgress: false,
        actions: { ...noActions, canReassign: true },
      }),
    );

    it("lists the other active barbers of the booking's branch and moves the booking", async () => {
      await open();
      button("Change barber")!.click();
      await settle();

      const names = Array.from(el().querySelectorAll(".option__label")).map((n) =>
        plain(n.textContent),
      );
      expect(names).toEqual(["Youssef Samir"]); // not Karim Adel (id 7): the booking's own barber

      dialogActions()[1].click(); // nothing chosen yet: Confirm is off
      expect(repo.reassigns).toEqual([]);

      el().querySelector<HTMLInputElement>('input[type="radio"]')!.click();
      fixture.detectChanges();
      dialogActions()[1].click();
      await settle();

      expect(repo.reassigns).toEqual([{ id: 482, barberId: 8 }]);
      expect(repo.reads).toEqual([482, 482]);
      expect(success).toHaveBeenCalledWith("BOOKINGS.BARBER_CHANGED");
    });

    it("isn't offered when the server doesn't allow it", async () => {
      read({ actions: noActions });
      await open();

      expect(button("Change barber")).toBeUndefined();
    });
  });

  describe("Refund sent", () => {
    const owed = () =>
      read({
        status: BookingStatus.Cancelled,
        isInProgress: false,
        refund: { status: RefundStatus.Waiting, amount: 340, feeAmount: null },
        actions: { ...noActions, canMarkRefunded: true },
      });

    it("asks first, naming the amount and the customer, and records nothing until confirmed", async () => {
      owed();
      await open();

      refundBtn()!.click();
      fixture.detectChanges();

      expect(plain(dialog()!.querySelector("h2")?.textContent)).toBe("Mark the refund as sent?");
      expect(plain(dialog()!.textContent)).toContain("EGP 340");
      expect(plain(dialog()!.textContent)).toContain("Ahmed Hassan");
      expect(plain(dialog()!.textContent)).toContain("OD-000482");
      expect(repo.refunds).toEqual([]);
    });

    it("records the refund, toasts, closes the dialog and re-reads the booking", async () => {
      owed();
      await open();
      refundBtn()!.click();
      fixture.detectChanges();

      dialogButtons()[1].click();
      await settle();

      expect(repo.refunds).toEqual([482]);
      expect(repo.reads).toEqual([482, 482]);
      expect(success).toHaveBeenCalledWith("BOOKINGS.REFUND_MARKED");
      expect(dialog()).toBeNull();
    });

    it("re-reads after a failure too (409: already marked)", async () => {
      owed();
      await open();
      repo.refund = () => throwError(() => ({ status: 409 }));
      refundBtn()!.click();
      fixture.detectChanges();

      dialogButtons()[1].click();
      await settle();

      expect(success).not.toHaveBeenCalled();
      expect(repo.reads).toEqual([482, 482]);
    });

    it("keeps the refund owed when the dialog is dismissed", async () => {
      owed();
      await open();
      refundBtn()!.click();
      fixture.detectChanges();

      dialogButtons()[0].click();
      fixture.detectChanges();

      expect(dialog()).toBeNull();
      expect(repo.refunds).toEqual([]);
    });
  });

  describe("loading, missing and failed", () => {
    it("shows a skeleton while the booking loads", () => {
      repo.read = () => new Subject<ApiResponse<BookingDetails>>();
      fixture = TestBed.createComponent(BookingDetailsPage);
      fixture.detectChanges();

      expect(el().querySelector(".skeletons")).not.toBeNull();
      expect(el().querySelector(".stage")).toBeNull();
    });

    it("says the booking doesn't exist for a 404 — with no retry", async () => {
      repo.read = () => throwError(() => ({ status: 404 }));
      await open();

      expect(text()).toContain("This booking doesn’t exist");
      expect(el().querySelector("app-failed-state")).toBeNull();
      expect(el().querySelector("a.back")?.getAttribute("href")).toBe("/main/bookings");
    });

    it("offers a retry when it couldn't load, and shows the booking after it", async () => {
      repo.read = () => throwError(() => ({ status: 500 }));
      await open();
      expect(el().querySelector("app-failed-state")).not.toBeNull();

      repo.read = () => of(ok(details()));
      el().querySelector<HTMLButtonElement>("app-failed-state button")!.click();
      await settle();

      expect(plain(stage().querySelector("h1")?.textContent)).toBe("OD-000482");
    });

    it("goes back to the list for an id that isn't a positive whole number", async () => {
      routeId = "abc";
      const navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);

      await open();

      expect(navigate).toHaveBeenCalledWith(["/main/bookings"]);
      expect(repo.reads).toEqual([]);
    });
  });

  describe("Arabic", () => {
    it("renders the page in Arabic, the other name in English", async () => {
      TestBed.inject(LanguageService).setLang("ar");
      await open();

      expect(slot("time")[0]).toBe("الميعاد");
      expect(slot("time")[1]).toContain("الجمعة");
      expect(slot("place")).toEqual(["الفرع", "مدينة نصر", "كرسي VIP 1"]);
      expect(plain(el().querySelector(".ledger__name")?.textContent)).toBe("قص شعر");
      expect(plain(el().querySelector(".ledger__sub")?.textContent)).toContain("Haircut");
    });
  });
});
