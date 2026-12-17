import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, Subject, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { AuthService } from "../../../auth/service/auth.service";
import { BARBER_REPOSITORY } from "../../../barbers/repository/barber.repository";
import { CARD_REFUND_REPOSITORY } from "../../../card-refunds/repository/card-refund.repository";
import {
  BookingDetails,
  BookingStatus,
  BookingType,
  CancelReason,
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
  let success: ReturnType<typeof vi.fn>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => plain(el().textContent);
  const hero = () => el().querySelector("app-details-hero")!;
  /** The hero's primary action (a button, or a link for "Review payment"). */
  const primary = () => hero().querySelector<HTMLElement>(".actions > app-button .btn");
  const primaryLabel = () => plain(primary()?.textContent);
  /** "Refund sent" — a button inside the refund card (not in the menu). */
  const refundBtn = () =>
    Array.from(el().querySelectorAll<HTMLElement>("app-details-section app-button .btn")).find(
      (b) => plain(b.textContent).includes("Refund sent"),
    );
  const trigger = () =>
    hero().querySelector<HTMLButtonElement>("app-action-menu button[aria-haspopup]");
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
  /** "label value" of every fact of the strip. */
  const facts = () =>
    Array.from(el().querySelectorAll("app-key-facts .facts__item")).map((f) =>
      Array.from(f.children)
        .map((c) => plain(c.textContent))
        .join(" "),
    );
  const banner = () => el().querySelector("app-status-banner");
  const steps = () =>
    Array.from(el().querySelectorAll("app-status-stepper li")).map((li) => ({
      label: plain(li.querySelector(".stepper__label")?.textContent),
      done: li.classList.contains("stepper__step--done"),
      current: li.classList.contains("stepper__step--current"),
    }));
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
            snapshot: {
              get paramMap() {
                return convertToParamMap({ id: routeId });
              },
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

  describe("hero", () => {
    it("reads the booking from the route and shows its number, status and type", async () => {
      await open();

      expect(repo.reads).toEqual([482]);
      expect(plain(hero().querySelector("h1")?.textContent)).toBe("OD-000482");
      const badges = Array.from(hero().querySelectorAll(".badges app-status-badge")).map((b) =>
        plain(b.textContent),
      );
      expect(badges).toEqual(["Started", "VIP"]);
    });

    it("sums the appointment up in one line: date and time range", async () => {
      await open();

      expect(plain(hero().querySelector(".hero__subtitle")?.textContent)).toBe(
        "Friday, November 13, 2026 · 7:00 PM – 7:50 PM",
      );
    });

    it("links back to the bookings list", async () => {
      await open();

      expect(hero().querySelector("a.back")?.getAttribute("href")).toBe("/main/bookings");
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
      read({ type: BookingType.Regular });
      await open();

      expect(hero().querySelectorAll(".badges app-status-badge")).toHaveLength(2);
    });
  });

  describe("appointment overview", () => {
    it("has a titled section with four tiles: date & time, duration, barber, total", async () => {
      await open();

      expect(plain(el().querySelector(".section-title")?.textContent)).toBe("Appointment overview");
      expect(facts()).toEqual([
        "Date & time Friday, Nov 13 7:00 PM",
        "Duration 50 min",
        "Barber Karim Adel Rating 4.9",
        "Total EGP 340",
      ]);
    });

    it("says the barber has no reviews yet — and invents no rating", async () => {
      read({ barber: { id: 7, fullName: "Karim Adel", averageRating: null } });
      await open();

      expect(facts()[2]).toBe("Barber Karim Adel No reviews yet");
      expect(el().querySelector(".facts__hint i")).toBeNull();
    });
  });

  describe("progress", () => {
    const at = (status: BookingStatus, inProgress = false) =>
      read({ status, isInProgress: inProgress, actions: noActions });

    it("marks the step the booking is at, and ticks the ones before it", async () => {
      at(BookingStatus.Confirmed, true); // Started
      await open();

      expect(steps()).toEqual([
        { label: "Payment review", done: true, current: false },
        { label: "Confirmed", done: true, current: false },
        { label: "In progress", done: false, current: true },
        { label: "Completed", done: false, current: false },
      ]);
    });

    it("starts at the first step for a booking waiting for its review", async () => {
      at(BookingStatus.PendingReview);
      await open();

      expect(steps().map((s) => s.current)).toEqual([true, false, false, false]);
    });

    it("is at Confirmed before the booking starts", async () => {
      at(BookingStatus.Confirmed, false);
      await open();

      expect(steps().map((s) => s.current)).toEqual([false, true, false, false]);
    });

    it("ticks every step of a Completed booking", async () => {
      at(BookingStatus.Completed);
      await open();

      expect(steps().every((s) => s.done)).toBe(true);
      expect(steps().some((s) => s.current)).toBe(false);
    });

    it("has no stepper (a banner instead) when the booking ended another way", async () => {
      for (const status of [BookingStatus.Rejected, BookingStatus.Expired, BookingStatus.NoShow]) {
        at(status);
        await open();
        expect(el().querySelector("app-status-stepper"), String(status)).toBeNull();
        expect(banner(), String(status)).not.toBeNull();
      }
    });

    it("tells the payment phase from the appointment phase", async () => {
      await open();

      expect(
        Array.from(el().querySelectorAll(".stepper__group")).map((g) => plain(g.textContent)),
      ).toEqual(["Payment", "Appointment"]);
    });

    it("has no banner while the booking is running its course", async () => {
      await open();

      expect(banner()).toBeNull();
    });
  });

  describe("banner, cancellation and refund", () => {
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
    const rows = (title: string) => {
      const section = Array.from(el().querySelectorAll("app-details-section")).find(
        (x) => plain(x.querySelector("h2")?.textContent) === title,
      );
      return Array.from(section?.querySelectorAll(".info__row") ?? []).map(
        (r) =>
          `${plain(r.querySelector("dt")?.textContent)}: ${plain(r.querySelector("dd")?.textContent)}`,
      );
    };

    it("a branch cancellation: the banner says who, the card says when, who and why", async () => {
      cancelled();
      await open();

      expect(plain(banner()!.querySelector(".banner__title")?.textContent)).toBe(
        "Cancelled by the branch · Mona Ibrahim",
      );
      expect(rows("Cancellation")).toEqual([
        "Cancelled on: Nov 20, 2026, 5:30 PM", // UTC 15:30 → Cairo
        "Cancelled by: The branch · Mona Ibrahim",
        "Note: The barber is sick and no other barber is available",
      ]);
    });

    it("a customer cancellation shows the reason they picked, or none", async () => {
      cancelled({
        cancellation: {
          cancelledAt: "2026-11-12T09:00:00Z",
          cancelledByBranch: false,
          cancelledByName: null,
          reason: CancelReason.WantAnotherTime,
          note: null,
        },
      });
      await open();
      expect(plain(banner()!.querySelector(".banner__title")?.textContent)).toBe(
        "Cancelled by the customer",
      );
      expect(rows("Cancellation")[2]).toBe("Reason: Wants another time");

      cancelled({
        cancellation: {
          cancelledAt: "2026-11-12T09:00:00Z",
          cancelledByBranch: false,
          cancelledByName: null,
          reason: null,
          note: null,
        },
      });
      await open();
      expect(rows("Cancellation")).toHaveLength(2);
    });

    it("the refund card shows the amount and the status; the fee only when there is one", async () => {
      cancelled();
      await open();
      expect(rows("Refund information")).toEqual(["Amount to refund: EGP 340"]);

      read({
        status: BookingStatus.NoShow,
        isInProgress: false,
        refund: { status: RefundStatus.Waiting, amount: 280, feeAmount: 70 },
        actions: noActions,
      });
      await open();
      expect(plain(banner()!.querySelector(".banner__title")?.textContent)).toBe(
        "Marked as missed",
      );
      expect(rows("Refund information")).toEqual([
        "Amount to refund: EGP 280",
        "Missed-booking fee: EGP 70",
      ]);
    });

    it("has no refund or cancellation card for a booking without them", async () => {
      await open();

      expect(rows("Refund information")).toEqual([]);
      expect(el().textContent).not.toContain("Refund information");
      expect(el().textContent).not.toContain("Cancelled on");
    });

    it("says an unreviewed booking expired, and a rejected one has no refund", async () => {
      read({
        status: BookingStatus.Expired,
        isInProgress: false,
        refund: { status: RefundStatus.Waiting, amount: 340, feeAmount: null },
        actions: noActions,
      });
      await open();
      expect(plain(banner()!.querySelector(".banner__title")?.textContent)).toBe("Expired");

      read({ status: BookingStatus.Rejected, isInProgress: false, actions: noActions });
      await open();
      expect(plain(banner()!.querySelector(".banner__title")?.textContent)).toBe(
        "Payment rejected",
      );
      expect(el().textContent).not.toContain("Refund information");
    });
  });

  describe("services & payment", () => {
    const rows = () =>
      Array.from(el().querySelectorAll(".services tbody tr")).map((r) =>
        Array.from(r.children).map((c) => plain(c.textContent)),
      );
    const summary = () =>
      Array.from(el().querySelectorAll(".summary__row")).map((r) =>
        Array.from(r.children)
          .map((c) => plain(c.textContent))
          .join(" "),
      );

    it("has a title with the number of services, and lists each service", async () => {
      await open();

      expect(plain(el().querySelector(".count")?.textContent)).toBe("2 services");
      expect(rows()).toEqual([
        ["Haircut", "30 min", "EGP 200"],
        ["Beard trim", "20 min", "EGP 140"],
      ]);
    });

    it("scrolls only the rows: a focusable, named region with sticky column heads", async () => {
      await open();
      const region = el().querySelector(".table-scroll")!;

      expect(region.getAttribute("role")).toBe("region");
      expect(region.getAttribute("tabindex")).toBe("0");
      expect(region.getAttribute("aria-label")).toBe("Services of this booking");
      expect(region.querySelector("thead")).not.toBeNull();
      // The payment summary is outside the scrolling region, so it never scrolls away.
      expect(region.contains(el().querySelector(".summary"))).toBe(false);
      expect(el().querySelectorAll(".services thead th[scope='col']")).toHaveLength(3);
      expect(el().querySelectorAll(".services tbody th[scope='row']")).toHaveLength(2);
    });

    it("the summary has the subtotal, the payment method and the total", async () => {
      await open();

      expect(summary()).toEqual(["Subtotal EGP 340", "Payment method InstaPay", "Total EGP 340"]);
      expect(el().querySelector(".summary .method i.pi-at")).not.toBeNull();
    });

    it("skips the subtotal for a single service, and shows the wallet icon", async () => {
      read({
        items: [{ nameAr: "قص شعر", nameEn: "Haircut", durationMinutes: 30, price: 200 }],
        payment: {
          method: PaymentMethod.MobileWallet,
          totalPrice: 200,
          subtotal: 200,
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
      });
      await open();

      expect(plain(el().querySelector(".count")?.textContent)).toBe("1 service");
      expect(summary()).toEqual(["Payment method Mobile wallet", "Total EGP 200"]);
      expect(el().querySelector(".summary .method i.pi-mobile")).not.toBeNull();
    });

    it("shows the points discount between the subtotal and the total (even for one service)", async () => {
      read({
        items: [{ nameAr: "قص شعر", nameEn: "Haircut", durationMinutes: 30, price: 340 }],
        payment: {
          method: PaymentMethod.InstaPay,
          totalPrice: 300,
          subtotal: 340,
          couponCode: null,
          couponDiscount: 0,
          pointsUsed: 400,
          pointsDiscount: 40,
          card: null,
          proofUrl: null,
          senderAccount: null,
          senderPhone: null,
          proofResubmitCount: 0,
          newProofDeadlineAt: null,
        },
      });
      await open();

      expect(summary()).toEqual([
        "Subtotal EGP 340",
        "Points discount 400 points −EGP 40",
        "Payment method InstaPay",
        "Total EGP 300",
      ]);
    });

    it("shows the coupon discount (with its code) above the points discount, and the total after both", async () => {
      read({
        items: [{ nameAr: "قص شعر", nameEn: "Haircut", durationMinutes: 30, price: 340 }],
        payment: {
          method: PaymentMethod.InstaPay,
          totalPrice: 250,
          subtotal: 340,
          couponCode: "SUMMER20",
          couponDiscount: 50,
          pointsUsed: 400,
          pointsDiscount: 40,
          card: null,
          proofUrl: null,
          senderAccount: null,
          senderPhone: null,
          proofResubmitCount: 0,
          newProofDeadlineAt: null,
        },
      });
      await open();

      expect(summary()).toEqual([
        "Subtotal EGP 340",
        "Coupon discount SUMMER20 −EGP 50",
        "Points discount 400 points −EGP 40",
        "Payment method InstaPay",
        "Total EGP 250",
      ]);
    });

    it("shows the subtotal row for a single service when only a coupon took something off", async () => {
      read({
        items: [{ nameAr: "قص شعر", nameEn: "Haircut", durationMinutes: 30, price: 200 }],
        payment: {
          method: PaymentMethod.InstaPay,
          totalPrice: 150,
          subtotal: 200,
          couponCode: "WELCOME50",
          couponDiscount: 50,
          pointsUsed: 0,
          pointsDiscount: 0,
          card: null,
          proofUrl: null,
          senderAccount: null,
          senderPhone: null,
          proofResubmitCount: 0,
          newProofDeadlineAt: null,
        },
      });
      await open();

      expect(summary()).toEqual([
        "Subtotal EGP 200",
        "Coupon discount WELCOME50 −EGP 50",
        "Payment method InstaPay",
        "Total EGP 150",
      ]);
    });

    it("has no coupon row when no coupon was used", async () => {
      read({});
      await open();

      expect(summary().join(" ")).not.toContain("Coupon discount");
    });

    it("a booking paid fully with points: method Points and 'Paid with points' as the total", async () => {
      read({
        payment: {
          method: PaymentMethod.Points,
          totalPrice: 0,
          subtotal: 340,
          couponCode: null,
          couponDiscount: 0,
          pointsUsed: 3400,
          pointsDiscount: 340,
          card: null,
          proofUrl: null,
          senderAccount: null,
          senderPhone: null,
          proofResubmitCount: 0,
          newProofDeadlineAt: null,
        },
      });
      await open();

      expect(summary().at(-2)).toBe("Payment method Points");
      expect(summary().at(-1)).toBe("Total Paid with points");
      expect(el().querySelector(".summary .method i.pi-star")).not.toBeNull();
    });

    it("says the points went back to the customer when the booking was rejected, expired or cancelled", async () => {
      read({
        status: BookingStatus.Rejected,
        payment: {
          method: PaymentMethod.InstaPay,
          totalPrice: 300,
          subtotal: 340,
          couponCode: null,
          couponDiscount: 0,
          pointsUsed: 400,
          pointsDiscount: 40,
          card: null,
          proofUrl: null,
          senderAccount: null,
          senderPhone: null,
          proofResubmitCount: 0,
          newProofDeadlineAt: null,
        },
      });
      await open();

      expect(plain(el().querySelector(".points-note")?.textContent)).toBe(
        "400 points were returned to the customer automatically.",
      );
    });

    it("says a missed booking keeps the points, and shows no note when none were used", async () => {
      read({
        status: BookingStatus.NoShow,
        payment: {
          method: PaymentMethod.InstaPay,
          totalPrice: 300,
          subtotal: 340,
          couponCode: null,
          couponDiscount: 0,
          pointsUsed: 400,
          pointsDiscount: 40,
          card: null,
          proofUrl: null,
          senderAccount: null,
          senderPhone: null,
          proofResubmitCount: 0,
          newProofDeadlineAt: null,
        },
      });
      await open();
      expect(plain(el().querySelector(".points-note")?.textContent)).toContain(
        "a missed booking keeps",
      );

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
      expect(rows()).toHaveLength(40);
      expect(el().querySelector(".summary")).not.toBeNull();

      read({ items: [] });
      await open();
      expect(plain(el().querySelector(".services__empty")?.textContent)).toBe(
        "No services in this booking.",
      );
    });
  });

  describe("customer", () => {
    it("shows who it is, the phone left-to-right, and the visit and missed chips", async () => {
      await open();
      const card = el().querySelector(".customer")!;

      expect(plain(card.querySelector(".customer__name")?.textContent)).toBe("Ahmed Hassan");
      expect(card.querySelector(".customer__phone")?.getAttribute("dir")).toBe("ltr");
      const chips = Array.from(el().querySelectorAll(".customer__chips app-status-badge")).map(
        (c) => plain(c.textContent),
      );
      expect(chips).toEqual(["12 visits", "1 missed"]);
    });

    it("keeps the missed chip calm when the customer never missed", async () => {
      read({ customer: { ...details().customer, noShowCount: 0 } });
      await open();

      const chip = el().querySelectorAll(".customer__chips app-status-badge")[1];
      expect(plain(chip.textContent)).toBe("0 missed");
      expect(chip.querySelector(".badge--danger")).toBeNull();
    });

    it("offers Call as a real tel: link and Profile as a link to the customer", async () => {
      await open();

      const links = Array.from(el().querySelectorAll<HTMLAnchorElement>(".customer__actions a"));
      expect(links.map((a) => plain(a.textContent))).toEqual(["Call", "View profile"]);
      expect(links[0].getAttribute("href")).toBe("tel:+201001234567");
      expect(links[1].getAttribute("href")).toBe("/main/customers/1203");
    });

    it("hides Profile without Customer.View", async () => {
      granted = ["Booking.View", "Booking.Manage"];
      await open();

      expect(
        Array.from(el().querySelectorAll(".customer__actions a")).map((a) => plain(a.textContent)),
      ).toEqual(["Call"]);
    });
  });

  describe("location", () => {
    const rows = () =>
      Array.from(el().querySelectorAll("app-info-list .info__row")).map(
        (r) =>
          `${plain(r.querySelector("dt")?.textContent)} ${plain(r.querySelector("dd")?.textContent)}`,
      );

    it("shows the branch and the chair", async () => {
      await open();

      expect(rows()).toEqual(["Branch Nasr City", "Chair VIP 1"]);
    });

    it("shows the address instead of a chair for a Home booking", async () => {
      read({ type: BookingType.Home, chair: null, homeAddress: "14 Al Nozha St, Heliopolis" });
      await open();

      expect(rows()).toEqual(["Branch Nasr City"]);
      expect(el().querySelector(".home__address")?.textContent?.trim()).toBe(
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

      expect(el().querySelector(".home__notes")?.textContent?.trim()).toBe("Ring the bell twice");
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

    it("shows no home block for an in-branch booking", async () => {
      await open();

      expect(el().querySelector(".home")).toBeNull();
    });
  });

  describe("the Actions menu", () => {
    it("lists only what the server allows, the destructive one last and apart", async () => {
      read({
        actions: {
          canComplete: true,
          canStart: false,
          canNoShow: true,
          canMarkRefunded: false,
          canRetryCardRefund: false,
          canMarkCardRefunded: false,
          canCancel: true,
          canReassign: true,
          canRequestNewProof: false,
        },
      });
      await open();

      expect(plain(trigger()?.textContent)).toContain("Actions");
      expect(menuLabels()).toEqual([
        "End session",
        "Mark as missed",
        "Change barber",
        "Cancel booking",
      ]);
      const last = menuEntries()[3];
      expect(last.classList.contains("menu__item--danger")).toBe(true);
      expect(last.classList.contains("menu__item--separated")).toBe(true);
    });

    it("a booking that hasn't started offers Change barber and Cancel only, and says what to expect", async () => {
      read({
        isInProgress: false,
        actions: {
          canComplete: false,
          canStart: false,
          canNoShow: false,
          canMarkRefunded: false,
          canRetryCardRefund: false,
          canMarkCardRefunded: false,
          canCancel: true,
          canReassign: true,
          canRequestNewProof: false,
        },
      });
      await open();

      expect(menuLabels()).toEqual(["Change barber", "Cancel booking"]);
      expect(plain(el().querySelector(".message")?.textContent)).toBe(
        "You can end the session or mark it as missed once it starts.",
      );
    });

    it("says what is going on in the header, for each stage", async () => {
      for (const [over, text] of [
        [
          { status: BookingStatus.Completed, isInProgress: false, actions: noActions },
          "This session has been completed.",
        ],
        [
          { status: BookingStatus.PendingReview, isInProgress: false, actions: noActions },
          "Waiting for the branch to review the payment.",
        ],
        [
          { actions: { ...noActions, canComplete: true, canStart: false, canNoShow: true } },
          "The session is in progress. You can end it or mark it as missed.",
        ],
      ] as Array<[Partial<BookingDetails>, string]>) {
        read(over);
        await open();
        expect(plain(el().querySelector(".message")?.textContent)).toBe(text);
      }
    });

    it("has no message once the booking ended another way (the banner says it)", async () => {
      read({ status: BookingStatus.Rejected, isInProgress: false, actions: noActions });
      await open();

      expect(el().querySelector(".message")).toBeNull();
    });

    it("a booking waiting for its payment review can jump to the review queue", async () => {
      granted = [...granted, "Booking.Review"];
      const navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
      read({ status: BookingStatus.PendingReview, isInProgress: false, actions: noActions });
      await open();

      expect(menuLabels()).toEqual(["Review payment"]);
      menuItem("Review payment")!.click();
      expect(navigate).toHaveBeenCalledWith(["/main/bookings/payment-reviews"]);
    });

    it("has no menu for a finished booking, nor without Booking.Manage", async () => {
      read({ status: BookingStatus.Completed, isInProgress: false, actions: noActions });
      await open();
      expect(trigger()).toBeNull();

      granted = ["Booking.View"];
      read({
        actions: {
          canComplete: true,
          canStart: false,
          canNoShow: true,
          canMarkRefunded: false,
          canRetryCardRefund: false,
          canMarkCardRefunded: false,
          canCancel: true,
          canReassign: true,
          canRequestNewProof: false,
        },
      });
      await open();
      expect(trigger()).toBeNull();
    });

    it("the menu closes after an entry is chosen", async () => {
      read({
        actions: {
          ...noActions,
          canComplete: true,
          canStart: false,
          canNoShow: true,
          canCancel: true,
        },
      });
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
    const startButton = () =>
      Array.from(
        el().querySelectorAll<HTMLButtonElement>(".header-actions app-button button"),
      ).find((b) => plain(b.textContent).includes("Start session"));

    it("shows a primary Start session button only when the server allows it", async () => {
      startable();
      await open();
      expect(startButton()).toBeDefined();
      expect(plain(el().querySelector(".message")?.textContent)).toContain(
        "Start the session when the customer is in the chair",
      );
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

    it("once started, End session stays and Mark as missed is gone", async () => {
      read({
        startedAt: "2026-11-13T19:02:00",
        actions: { ...noActions, canStart: false, canComplete: true, canNoShow: false },
      });
      await open();

      expect(menuLabels()).toContain("End session");
      expect(menuLabels()).not.toContain("Mark as missed");
      expect(startButton()).toBeUndefined();
    });
  });

  describe("End session", () => {
    it("asks first, then ends the session, toasts and re-reads the booking", async () => {
      await open();

      menuItem("End session")!.click();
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
      menuItem("End session")!.click();
      fixture.detectChanges();

      dialogButtons()[0].click();
      fixture.detectChanges();

      expect(dialog()).toBeNull();
      expect(repo.completes).toEqual([]);
    });

    it("re-reads after a failure too (409): what was on screen is out of date", async () => {
      await open();
      repo.complete = () => throwError(() => ({ status: 409 }));
      menuItem("End session")!.click();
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
      menuItem("Mark as missed")!.click();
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
      menuItem("Mark as missed")!.click();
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
      menuItem("Change barber")!.click();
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

      expect(menuItem("Change barber")).toBeUndefined();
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
      expect(el().querySelector("app-details-hero")).toBeNull();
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

      expect(plain(hero().querySelector("h1")?.textContent)).toBe("OD-000482");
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
    it("renders the page in Arabic: header, tiles and services", async () => {
      TestBed.inject(LanguageService).setLang("ar");
      await open();

      expect(plain(hero().querySelector(".hero__subtitle")?.textContent)).toContain("الجمعة");
      expect(facts()[1]).toContain("المدة");
      expect(plain(trigger()?.textContent)).toContain("الإجراءات");
      expect(plain(el().querySelector(".section-title")?.textContent)).toBe("نظرة عامة على الموعد");
      expect(el().querySelector(".services__name")?.textContent).toContain("قص شعر");
    });
  });
});
