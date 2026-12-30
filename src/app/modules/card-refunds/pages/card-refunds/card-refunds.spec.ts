import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, Subject, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../../../assets/i18n/en.json";
import { LanguageService } from "@core/services/language.service";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import { BranchesService } from "../../../branches/service/branches.service";
import { PaymentMethod } from "../../../bookings/model/booking.model";
import {
  CardRefundKind,
  FailedCardRefund,
  FailedCardRefundsQuery,
} from "../../model/card-refund.model";
import { CARD_REFUND_REPOSITORY } from "../../repository/card-refund.repository";
import { AuthService } from "../../../auth/service/auth.service";
import { CardRefundsPage } from "./card-refunds";

const plain = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function row(paymentId: number, over: Partial<FailedCardRefund> = {}): FailedCardRefund {
  return {
    paymentId,
    kind: CardRefundKind.BookingRefund,
    bookingId: 400 + paymentId,
    bookingNumber: `OD-0004${paymentId}`,
    bookingStatus: 6,
    canOpenBooking: true,
    branch: { id: 1, nameAr: "الزمالك", nameEn: "Zamalek" },
    customer: { fullName: `Customer ${paymentId}`, phoneNumber: "+201001234567" },
    paymentMethod: PaymentMethod.Card,
    manualRefundOnly: false,
    reference: `ref-${paymentId}`,
    transactionId: 280_000_000 + paymentId,
    cardBrand: "Visa",
    cardLast4: "4242",
    amount: 144,
    failureMessage: "Paymob refused the refund or couldn't be reached.",
    paidAt: "2026-11-13T07:00:00.000Z",
    failedAt: "2026-11-13T07:05:00.000Z",
    ...over,
  };
}

function envelope(
  data: FailedCardRefund[],
  over: Partial<PaginationMeta> = {},
): ApiResponse<FailedCardRefund[]> {
  return {
    status: true,
    statusCode: 200,
    message: "ok",
    errors: null,
    meta: {
      currentPage: 1,
      pageSize: 20,
      totalPages: 1,
      totalCount: data.length,
      hasPreviousPage: false,
      hasNextPage: false,
      additionalData: { count: data.length, amount: data.reduce((s, r) => s + r.amount, 0) },
      ...over,
    },
    data,
  };
}

const done = (): ApiResponse<null> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data: null,
});

class FakeRepo {
  queries: FailedCardRefundsQuery[] = [];
  retried: number[] = [];
  marked: number[] = [];
  respond: (q: FailedCardRefundsQuery) => Observable<ApiResponse<FailedCardRefund[]>> = () =>
    of(envelope([]));
  retryWith: () => Observable<ApiResponse<null>> = () => of(done());
  markWith: () => Observable<ApiResponse<null>> = () => of(done());

  getFailedCardRefunds(q: FailedCardRefundsQuery) {
    this.queries.push(structuredClone(q));
    return this.respond(q);
  }
  retryCardRefund(paymentId: number) {
    this.retried.push(paymentId);
    return this.retryWith();
  }
  markCardRefunded(paymentId: number) {
    this.marked.push(paymentId);
    return this.markWith();
  }
  get last(): FailedCardRefundsQuery {
    return this.queries[this.queries.length - 1];
  }
}

describe("CardRefundsPage", () => {
  let repo: FakeRepo;
  let fixture: ComponentFixture<CardRefundsPage>;
  let branches: Array<{ id: number; nameAr: string; nameEn: string }>;
  let success: ReturnType<typeof vi.fn>;
  let canManage: boolean;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => plain(el().textContent);
  const branchSelect = () =>
    el().querySelector<HTMLSelectElement>('app-filter-select select[aria-label="Branch"]')!;
  const skeletonRows = () => el().querySelectorAll(".dt__row--skeleton");
  const dataRows = () =>
    Array.from(el().querySelectorAll<HTMLElement>(".dt__row:not(.dt__row--skeleton)"));
  const retryButtons = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>(".row-actions button")).filter((b) =>
      plain(b.textContent).includes("Retry via Paymob"),
    );
  const markButtons = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>(".row-actions button")).filter((b) =>
      plain(b.textContent).includes("Mark as refunded manually"),
    );
  const confirmDialog = () => el().querySelector<HTMLElement>('[role="alertdialog"]');
  const confirmButtons = () =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('[role="alertdialog"] app-button button'));
  const confirmButton = (label: string) =>
    confirmButtons().find((b) => plain(b.textContent).includes(label))!;
  const nextPageButton = () =>
    el().querySelector<HTMLButtonElement>('.dt__page--arrow[aria-label="Next"]')!;

  async function open(initial?: ApiResponse<FailedCardRefund[]>) {
    if (initial) repo.respond = () => of(initial);
    fixture = TestBed.createComponent(CardRefundsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    repo = new FakeRepo();
    branches = [
      { id: 2, nameAr: "فرع ب", nameEn: "Branch B" },
      { id: 1, nameAr: "فرع أ", nameEn: "Branch A" },
    ];
    success = vi.fn();
    canManage = true;
    TestBed.configureTestingModule({
      imports: [CardRefundsPage, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: CARD_REFUND_REPOSITORY, useValue: repo },
        { provide: AuthService, useValue: { hasPermission: () => canManage } },
        { provide: BranchesService, useValue: { loadOptions: () => of(branches) } },
        { provide: NotificationService, useValue: { success, warning: vi.fn() } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
    TestBed.inject(LanguageService);
  });

  afterEach(() => {
    localStorage.removeItem("odl_lang");
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  describe("opening", () => {
    it("loads every branch by default, with the branch filter offering All branches + each branch", async () => {
      await open(envelope([row(1)]));

      expect(repo.last).toEqual({ pageNumber: 1, pageSize: 20 });
      expect(branchSelect().value).toBe("");
      const labels = Array.from(branchSelect().options).map((o) => plain(o.textContent));
      expect(labels).toEqual(["All branches", "Branch A", "Branch B"]);
    });

    it("shows skeleton rows, not an empty state, while the first load runs", () => {
      repo.respond = () => new Subject<ApiResponse<FailedCardRefund[]>>();
      fixture = TestBed.createComponent(CardRefundsPage);
      fixture.detectChanges();

      expect(skeletonRows().length).toBeGreaterThan(0);
      expect(text()).not.toContain("No failed card refunds");
    });
  });

  describe("rows", () => {
    it("renders the row's booking, branch, customer, card, amount and failure message", async () => {
      await open(
        envelope([
          row(1, {
            bookingNumber: "OD-000414",
            branch: { id: 1, nameAr: "الزمالك", nameEn: "Zamalek" },
            customer: { fullName: "Omar Fawzy", phoneNumber: "+201090011223" },
            cardBrand: "Visa",
            cardLast4: "4242",
            amount: 144,
            failureMessage: "Paymob refused the refund or couldn't be reached.",
          }),
        ]),
      );

      const row0 = dataRows()[0];
      expect(plain(row0.textContent)).toContain("OD-000414");
      expect(plain(row0.textContent)).toContain("Zamalek");
      expect(plain(row0.textContent)).toContain("Omar Fawzy");
      expect(plain(row0.textContent)).toContain("Visa");
      expect(plain(row0.textContent)).toContain("4242");
      // The failure reason is written under the amount, not in its own column.
      expect(plain(row0.querySelector(".failure-text")?.textContent)).toContain(
        "Paymob refused the refund",
      );
    });

    it("links to the booking only when canOpenBooking is true", async () => {
      await open(
        envelope([
          row(1, { bookingId: 500, bookingNumber: "OD-000500", canOpenBooking: true }),
          row(2, { bookingId: 501, bookingNumber: "OD-000501", canOpenBooking: false }),
        ]),
      );

      const rows = dataRows();
      expect(rows[0].querySelector("a.number")).not.toBeNull();
      expect(rows[1].querySelector("a.number")).toBeNull();
      expect(plain(rows[1].textContent)).toContain("OD-000501");
    });

    it("shows the total owed banner from the response's counters", async () => {
      await open(envelope([row(1, { amount: 144 }), row(2, { amount: 100 })]));
      expect(text()).toContain("Cases: 2");
    });

    it("has no owed banner at zero, and a quiet branch doesn't claim every refund went through", async () => {
      await open(envelope([]));
      expect(text()).not.toContain("Cases:");

      branchSelect().value = "2";
      branchSelect().dispatchEvent(new Event("change"));
      await settle();

      expect(text()).toContain(en.CARD_REFUNDS.NO_RESULTS_TITLE);
    });
  });

  describe("branch filter", () => {
    it("opens on the branch a link asks for", async () => {
      vi.spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap, "get").mockReturnValue("2");
      await open(envelope([row(1)]));

      expect(repo.last.branchId).toBe(2);
    });

    it("narrows the list to the chosen branch", async () => {
      await open(envelope([row(1)]));

      branchSelect().value = "2";
      branchSelect().dispatchEvent(new Event("change"));
      await settle();

      expect(repo.last).toEqual({ branchId: 2, pageNumber: 1, pageSize: 20 });
    });
  });

  describe("pagination", () => {
    it("requests the next page", async () => {
      await open(
        envelope([row(1)], {
          totalCount: 40,
          totalPages: 2,
          hasNextPage: true,
        }),
      );

      nextPageButton().click();
      await settle();

      expect(repo.last).toEqual({ pageNumber: 2, pageSize: 20 });
    });
  });

  describe("retry", () => {
    it("shows no refund buttons without Booking.Manage", async () => {
      canManage = false;
      await open(envelope([row(1)]));

      expect(dataRows().length).toBeGreaterThan(0);
      expect(retryButtons()).toEqual([]);
      expect(markButtons()).toEqual([]);
    });

    it("asks for confirmation, then retries via the repository", async () => {
      await open(envelope([row(42, { bookingNumber: "OD-000442" })]));

      retryButtons()[0].click();
      fixture.detectChanges();

      expect(confirmDialog()).not.toBeNull();
      expect(plain(confirmDialog()!.textContent)).toContain("Retry this refund via Paymob?");

      confirmButton("Yes, retry").click();
      await settle();

      expect(repo.retried).toEqual([42]);
      expect(success).toHaveBeenCalledWith("CARD_REFUNDS.RETRY_SUCCESS");
      expect(confirmDialog()).toBeNull();
    });

    it("does nothing when cancelled", async () => {
      await open(envelope([row(42)]));

      retryButtons()[0].click();
      fixture.detectChanges();
      confirmButton("Cancel").click();
      fixture.detectChanges();

      expect(confirmDialog()).toBeNull();
      expect(repo.retried).toEqual([]);
    });
  });

  describe("mark as refunded", () => {
    it("asks for confirmation with the amount, customer and booking number, then records it", async () => {
      await open(
        envelope([
          row(77, {
            bookingNumber: "OD-000477",
            customer: { fullName: "Mona Adel", phoneNumber: "+201001234567" },
            amount: 180,
          }),
        ]),
      );

      markButtons()[0].click();
      fixture.detectChanges();

      const message = plain(confirmDialog()!.textContent);
      expect(message).toContain("Mona Adel");
      expect(message).toContain("OD-000477");

      confirmButton("Yes, mark as refunded").click();
      await settle();

      expect(repo.marked).toEqual([77]);
      expect(success).toHaveBeenCalledWith("CARD_REFUNDS.MARK_SUCCESS");
    });
  });

  describe("error state", () => {
    it("shows the failed state (not the empty state) when the first load fails", async () => {
      repo.respond = () => throwError(() => new Error("boom"));
      fixture = TestBed.createComponent(CardRefundsPage);
      fixture.detectChanges();
      await settle();

      expect(text()).not.toContain("No failed card refunds");
      const retry = el().querySelector<HTMLButtonElement>("app-failed-state button")!;
      expect(retry).not.toBeNull();
    });

    it("retry from the failed state reloads", async () => {
      repo.respond = () => throwError(() => new Error("boom"));
      fixture = TestBed.createComponent(CardRefundsPage);
      fixture.detectChanges();
      await settle();

      repo.respond = () => of(envelope([row(1)]));
      el().querySelector<HTMLButtonElement>("app-failed-state button")!.click();
      await settle();

      expect(dataRows()).toHaveLength(1);
    });
  });
});
