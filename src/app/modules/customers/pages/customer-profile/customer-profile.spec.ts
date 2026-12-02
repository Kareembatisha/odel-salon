import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { LanguageService } from "@core/services/language.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { BookingStatus, BookingType, RefundStatus } from "../../../bookings/model/booking.model";
import {
  CustomerBooking,
  CustomerDetails,
  CustomerPointsEntry,
  PointsEntryType,
} from "../../model/customer.model";
import { CUSTOMER_REPOSITORY } from "../../repository/customer.repository";
import { CustomerProfilePage } from "./customer-profile";

const plain = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function booking(id: number, over: Partial<CustomerBooking> = {}): CustomerBooking {
  return {
    id,
    bookingNumber: `OD-${String(id).padStart(6, "0")}`,
    startAt: "2026-10-09T18:00:00",
    items: [
      { nameAr: "قص شعر", nameEn: "Haircut" },
      { nameAr: "تهذيب اللحية", nameEn: "Beard trim" },
    ],
    barber: { fullName: "Karim Adel" },
    type: BookingType.Regular,
    branch: { id: 1, nameAr: "مدينة نصر", nameEn: "Nasr City" },
    status: BookingStatus.Completed,
    isInProgress: false,
    totalPrice: 340,
    refund: null,
    cancelledByBranch: null,
    rating: null,
    ...over,
  };
}

function customer(over: Partial<CustomerDetails> = {}): CustomerDetails {
  return {
    id: 1203,
    fullName: "Ahmed Hassan",
    countryCode: "+20",
    phoneNumber: "+201001234567",
    email: "ahmed.hassan@gmail.com",
    imageUrl: null,
    createdAt: "2026-03-04T10:15:22",
    visitsCount: 12,
    missedCount: 1,
    lastMissedDate: "2026-09-03",
    bookingsCount: 14,
    latestBookings: [booking(455, { rating: 5 })],
    pointsBalance: 300,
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

const POINTS: CustomerPointsEntry[] = [
  {
    id: 40,
    type: PointsEntryType.Redeemed,
    points: -300,
    bookingId: 482,
    bookingNumber: "OD-000482",
    expiresAt: "2027-05-20T19:10:00Z",
    createdAt: "2026-11-28T10:19:40Z",
  },
  {
    id: 33,
    type: PointsEntryType.Earned,
    points: 300,
    bookingId: 455,
    bookingNumber: "OD-000455",
    expiresAt: "2027-05-20T19:10:00Z",
    createdAt: "2026-11-20T19:10:00Z",
  },
];

describe("CustomerProfilePage", () => {
  let fixture: ComponentFixture<CustomerProfilePage>;
  let read: () => Observable<ApiResponse<CustomerDetails>>;
  let reads: number[];
  let routeId: string;
  let readPoints: () => Observable<ApiResponse<CustomerPointsEntry[]>>;
  let pointsReads: Array<{ id: number; pageNumber: number; pageSize: number }>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => plain(el().textContent);
  /** Rows of the bookings table (desktop layout). */
  const bookingRows = () => Array.from(el().querySelectorAll<HTMLElement>("tbody tr.dt__row"));
  const cells = (row: HTMLElement) =>
    Array.from(row.querySelectorAll("td")).map((c) => plain(c.textContent));
  const facts = () =>
    Array.from(el().querySelectorAll("app-key-facts .facts__item")).map((f) =>
      Array.from(f.children)
        .map((c) => plain(c.textContent))
        .join(" "),
    );
  const link = (label: string) =>
    Array.from(el().querySelectorAll<HTMLAnchorElement>("a")).find((a) =>
      plain(a.textContent).includes(label),
    );

  async function open() {
    fixture = TestBed.createComponent(CustomerProfilePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    reads = [];
    pointsReads = [];
    readPoints = () => of(ok<CustomerPointsEntry[]>(POINTS));
    routeId = "1203";
    read = () => of(ok(customer()));
    TestBed.configureTestingModule({
      imports: [CustomerProfilePage, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        {
          provide: CUSTOMER_REPOSITORY,
          useValue: {
            getCustomerById: (id: number) => {
              reads.push(id);
              return read();
            },
            getCustomerPoints: (id: number, q: { pageNumber: number; pageSize: number }) => {
              pointsReads.push({ id, ...q });
              return readPoints();
            },
          },
        },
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

  it("reads the customer of the route", async () => {
    await open();

    expect(reads).toEqual([1203]);
  });

  describe("hero", () => {
    it("shows who the customer is: name and since (a Cairo date)", async () => {
      await open();

      expect(plain(el().querySelector("app-details-hero h1")?.textContent)).toBe("Ahmed Hassan");
      expect(text()).toContain("Customer since Mar 4, 2026");
      expect(el().querySelector("app-details-hero app-avatar")).not.toBeNull();
    });

    it("offers Call as the primary action, a real tel: link", async () => {
      await open();
      const call = el().querySelector<HTMLAnchorElement>(
        "app-details-hero .actions a.btn--primary",
      )!;

      expect(plain(call.textContent)).toBe("Call");
      expect(call.getAttribute("href")).toBe("tel:+201001234567");
    });

    it("'All bookings (14)' opens the Bookings list filtered to this customer", async () => {
      await open();
      const all = Array.from(el().querySelectorAll<HTMLAnchorElement>("app-details-hero a")).find(
        (a) => plain(a.textContent).includes("All bookings (14)"),
      )!;

      expect(all.getAttribute("href")).toBe("/main/bookings?customerId=1203");
    });

    it("has no 'All bookings' link for a customer without bookings", async () => {
      read = () => of(ok(customer({ bookingsCount: 0, latestBookings: [] })));
      await open();

      expect(link("All bookings")).toBeUndefined();
    });

    it("puts the customer's name in the breadcrumb", async () => {
      const set = vi.spyOn(TestBed.inject(BreadcrumbService), "setBreadcrumbs");

      await open();

      expect(set).toHaveBeenCalledWith([
        { label: "LAYOUT.NAV.CUSTOMERS", route: "/main/customers" },
        { label: "Ahmed Hassan" },
      ]);
    });
  });

  describe("key facts", () => {
    it("shows the visits, the missed bookings (with the last one) and all the bookings", async () => {
      await open();

      expect(facts()).toEqual([
        "Completed visits 12",
        "Missed bookings 1 Last missed: Sep 3, 2026",
        "All bookings 14",
        "Points 300 Available balance",
      ]);
    });

    it("leaves the last-missed hint out when the customer never missed", async () => {
      read = () => of(ok(customer({ missedCount: 0, lastMissedDate: null })));
      await open();

      expect(facts()[1]).toBe("Missed bookings 0");
    });

    it("marks the missed figure in red only when there is one", async () => {
      await open();
      expect(el().querySelectorAll("app-key-facts .facts__item--danger")).toHaveLength(1);

      read = () => of(ok(customer({ missedCount: 0, lastMissedDate: null })));
      await open();
      expect(el().querySelectorAll("app-key-facts .facts__item--danger")).toHaveLength(0);
    });
  });

  describe("contact", () => {
    it("lists the phone (a left-to-right tel: link) and the email (a mailto: link)", async () => {
      await open();
      const rows = Array.from(el().querySelectorAll("app-info-list .info__row"));

      expect(rows.map((r) => plain(r.querySelector("dt")?.textContent))).toEqual([
        "Phone",
        "Email",
      ]);
      const phone = rows[0].querySelector("a")!;
      expect(phone.getAttribute("href")).toBe("tel:+201001234567");
      expect(phone.getAttribute("dir")).toBe("ltr");
      expect(rows[1].querySelector("a")?.getAttribute("href")).toBe(
        "mailto:ahmed.hassan@gmail.com",
      );
    });
  });

  describe("latest bookings", () => {
    it("is a table: the booking number links to its details, then when, services, amount, status", async () => {
      await open();
      const row = bookingRows()[0];

      expect(row.querySelector("a.number")!.getAttribute("href")).toBe("/main/bookings/455");
      const c = cells(row);
      expect(c[0]).toBe("OD-000455");
      expect(c[1]).toContain("Karim Adel · Nasr City");
      expect(c[2]).toContain("Haircut, Beard trim");
      expect(c[3]).toContain("340");
      expect(c[4]).toBe("Completed");
    });

    it("opens the booking when a row is clicked", async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
      await open();

      bookingRows()[0].click();

      expect(navigate).toHaveBeenCalledWith(["/main/bookings", 455]);
    });

    it("shows a rating only for a rated booking", async () => {
      read = () => of(ok(customer({ latestBookings: [booking(1, { rating: 4 }), booking(2)] })));
      await open();

      expect(bookingRows().map((r) => r.querySelector(".rating") !== null)).toEqual([true, false]);
    });

    it("badges VIP and Home bookings but not Regular ones", async () => {
      read = () =>
        of(
          ok(
            customer({
              latestBookings: [
                booking(1, { type: BookingType.Vip }),
                booking(2, { type: BookingType.Home }),
                booking(3),
              ],
            }),
          ),
        );
      await open();

      expect(
        bookingRows().map((r) => r.querySelectorAll("td:first-child app-status-badge").length),
      ).toEqual([1, 1, 0]);
    });

    it("says 'Started' for a booking in progress", async () => {
      read = () =>
        of(
          ok(
            customer({
              latestBookings: [booking(1, { status: BookingStatus.Confirmed, isInProgress: true })],
            }),
          ),
        );
      await open();

      expect(cells(bookingRows()[0])[4]).toBe("Started");
    });

    it("says who cancelled a Cancelled booking and what is owed", async () => {
      read = () =>
        of(
          ok(
            customer({
              latestBookings: [
                booking(1, {
                  status: BookingStatus.Cancelled,
                  cancelledByBranch: true,
                  refund: { status: RefundStatus.Waiting, amount: 340, feeAmount: null },
                }),
                booking(2, {
                  status: BookingStatus.Cancelled,
                  cancelledByBranch: false,
                  refund: { status: RefundStatus.Sent, amount: 120, feeAmount: null },
                }),
              ],
            }),
          ),
        );
      await open();

      const [byBranch, byCustomer] = bookingRows().map((r) => cells(r)[4]);
      expect(byBranch).toContain("Cancelled by the branch");
      expect(byBranch).toContain("Refund waiting");
      expect(byCustomer).toContain("Cancelled by the customer");
      expect(byCustomer).toContain("Refund sent");
      expect(bookingRows()[0].querySelector(".refund--waiting")).not.toBeNull();
      expect(bookingRows()[1].querySelector(".refund--waiting")).toBeNull();
    });

    it("shows the fee of a missed booking", async () => {
      read = () =>
        of(
          ok(
            customer({
              latestBookings: [
                booking(1, {
                  status: BookingStatus.NoShow,
                  totalPrice: 350,
                  refund: { status: RefundStatus.Sent, amount: 280, feeAmount: 70 },
                }),
              ],
            }),
          ),
        );
      await open();

      expect(cells(bookingRows()[0])[4]).toContain("70");
      expect(cells(bookingRows()[0])[4]).toContain("280");
    });

    it("says so, instead of an empty table, for a customer without bookings", async () => {
      read = () => of(ok(customer({ bookingsCount: 0, latestBookings: [] })));
      await open();

      expect(el().querySelector("app-data-table")).toBeNull();
      expect(text()).toContain("This customer hasn’t booked yet.");
    });
  });

  describe("failures", () => {
    it("says the customer doesn't exist for a 404, without a retry", async () => {
      read = () => throwError(() => ({ status: 404 }));
      await open();

      expect(text()).toContain("This customer doesn’t exist");
      expect(el().querySelector("app-failed-state")).toBeNull();
    });

    it("offers a retry when it couldn't load, and shows the customer after it", async () => {
      read = () => throwError(() => ({ status: 500 }));
      await open();
      expect(el().querySelector("app-failed-state")).not.toBeNull();

      read = () => of(ok(customer()));
      el().querySelector<HTMLButtonElement>("app-failed-state button")!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(plain(el().querySelector("h1")?.textContent)).toBe("Ahmed Hassan");
      expect(reads).toEqual([1203, 1203]);
    });

    it("goes back to the list for an id that isn't a positive whole number", async () => {
      routeId = "abc";
      const navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);

      await open();

      expect(navigate).toHaveBeenCalledWith(["/main/customers"]);
      expect(reads).toEqual([]);
    });
  });

  it("switches to Arabic: labels, the since date and the facts follow", async () => {
    await open();

    TestBed.inject(LanguageService).setLang("ar");
    fixture.detectChanges();

    expect(text()).toContain("عميل منذ");
    expect(text()).toContain("كل الحجوزات");
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    localStorage.removeItem("odl_lang");
  });

  describe("points", () => {
    const tab = (label: string) =>
      Array.from(el().querySelectorAll<HTMLElement>("app-tabs [role=tab]")).find((t) =>
        plain(t.textContent).includes(label),
      )!;
    const openPoints = async () => {
      await open();
      tab("Points").click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    it("opens on the bookings and does not read the history until the tab is opened", async () => {
      await open();

      expect(bookingRows()).toHaveLength(1);
      expect(pointsReads).toEqual([]);
    });

    it("reads the first page of the history when the Points tab opens", async () => {
      await openPoints();

      expect(pointsReads).toEqual([{ id: 1203, pageNumber: 1, pageSize: 10 }]);
    });

    it("lists the rows: type, signed points (green when it adds), booking and expiry on + rows", async () => {
      await openPoints();
      const rows = bookingRows();

      expect(rows).toHaveLength(2);
      expect(cells(rows[0])[0]).toBe("Used");
      expect(cells(rows[0])[1]).toBe("−300");
      expect(cells(rows[0])[2]).toBe("OD-000482");
      expect(cells(rows[1])[0]).toBe("Earned");
      expect(cells(rows[1])[1]).toContain("+300");
      expect(cells(rows[1])[1]).toContain("Expires May 20, 2027");
      expect(rows[1].querySelector(".points--plus")).not.toBeNull();
      expect(rows[0].querySelector(".points--plus")).toBeNull();
    });

    it("says there is nothing yet for an empty history", async () => {
      readPoints = () => of(ok<CustomerPointsEntry[]>([]));
      await openPoints();

      expect(text()).toContain("No points yet");
    });

    it("offers a retry when the history fails, and the profile stays", async () => {
      readPoints = () => throwError(() => ({ status: 500 }));
      await openPoints();

      expect(el().querySelector("app-failed-state")).not.toBeNull();
      expect(plain(el().querySelector("app-details-hero h1")?.textContent)).toBe("Ahmed Hassan");
    });

    it("shows 'Paid with points' for a booking whose amount was fully covered by points", async () => {
      read = () => of(ok(customer({ latestBookings: [booking(482, { totalPrice: 0 })] })));
      await open();

      expect(cells(bookingRows()[0]).join(" ")).toContain("Paid with points");
    });
  });
});
