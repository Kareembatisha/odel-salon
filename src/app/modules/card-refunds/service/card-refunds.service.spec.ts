import { TestBed } from "@angular/core/testing";
import { Observable, Subject, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse, PaginationMeta } from "@shared/model/api_response.model";
import { BranchesService } from "../../branches/service/branches.service";
import { PaymentMethod } from "../../bookings/model/booking.model";
import {
  CardRefundKind,
  FailedCardRefund,
  FailedCardRefundsQuery,
} from "../model/card-refund.model";
import { CARD_REFUND_REPOSITORY } from "../repository/card-refund.repository";
import { CARD_REFUNDS_PAGE_SIZE, CardRefundsService } from "./card-refunds.service";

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

function meta(over: Partial<PaginationMeta> = {}): PaginationMeta {
  return {
    currentPage: 1,
    pageSize: CARD_REFUNDS_PAGE_SIZE,
    totalPages: 1,
    totalCount: 0,
    hasPreviousPage: false,
    hasNextPage: false,
    additionalData: { count: 0, amount: 0 },
    ...over,
  };
}

const ok = (data: FailedCardRefund[], m: PaginationMeta = meta({ totalCount: data.length })) => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: m,
  data,
});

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
    of(ok([]));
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

describe("CardRefundsService", () => {
  let service: CardRefundsService;
  let repo: FakeRepo;
  let branches: Array<{ id: number; nameAr: string; nameEn: string }>;
  let success: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    repo = new FakeRepo();
    branches = [
      { id: 2, nameAr: "فرع ب", nameEn: "Branch B" },
      { id: 1, nameAr: "فرع أ", nameEn: "Branch A" },
    ];
    success = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: CARD_REFUND_REPOSITORY, useValue: repo },
        { provide: BranchesService, useValue: { loadOptions: () => of(branches) } },
        { provide: NotificationService, useValue: { success, warning: vi.fn() } },
      ],
    });
    service = TestBed.inject(CardRefundsService);
  });

  describe("initialize", () => {
    it("loads the branch options once, sorted by id, then the first page of every branch", () => {
      service.initialize();

      expect(service.branches()).toEqual([
        { id: 1, nameAr: "فرع أ", nameEn: "Branch A" },
        { id: 2, nameAr: "فرع ب", nameEn: "Branch B" },
      ]);
      expect(repo.queries).toHaveLength(1);
      expect(repo.last).toEqual({ pageNumber: 1, pageSize: CARD_REFUNDS_PAGE_SIZE });
    });

    it("doesn't reload branch options the second time the page opens", () => {
      service.initialize();
      service.initialize();

      expect(repo.queries).toHaveLength(2);
    });

    it("resets the branch filter and page back to 1 every time the page opens", () => {
      service.initialize();
      service.selectBranch(1);
      service.setPage(2);

      service.initialize();

      expect(repo.last).toEqual({ pageNumber: 1, pageSize: CARD_REFUNDS_PAGE_SIZE });
    });

    it("exposes the rows, paging and counters from the response", () => {
      repo.respond = () =>
        of(
          ok([row(1), row(2)], meta({ totalCount: 2, additionalData: { count: 2, amount: 300 } })),
        );

      service.initialize();

      expect(service.rows()).toHaveLength(2);
      expect(service.counters()).toEqual({ count: 2, amount: 300 });
    });
  });

  describe("load failures", () => {
    it("sets hasError and keeps the previous rows on a server error", () => {
      repo.respond = () => of(ok([row(1)]));
      service.initialize();
      expect(service.rows()).toHaveLength(1);

      repo.respond = () => throwError(() => new Error("boom"));
      service.load();

      expect(service.hasError()).toBe(true);
      expect(service.rows()).toHaveLength(1); // unchanged
    });

    it("sets hasError when the API answers status: false", () => {
      repo.respond = () => of({ ...ok([]), status: false, message: "nope" });
      service.initialize();

      expect(service.hasError()).toBe(true);
    });

    it("only the latest in-flight request may write the rows (a slow stale one can't)", () => {
      const slow = new Subject<ApiResponse<FailedCardRefund[]>>();
      const fast = new Subject<ApiResponse<FailedCardRefund[]>>();
      let call = 0;
      repo.respond = () => (call++ === 0 ? slow : fast);

      service.initialize(); // kicks off the slow request (branches resolve synchronously)
      service.load(); // a second, newer request

      fast.next(ok([row(9)]));
      fast.complete();
      slow.next(ok([row(1), row(2)])); // arrives late — must be ignored
      slow.complete();

      expect(service.rows().map((r) => r.paymentId)).toEqual([9]);
    });
  });

  describe("selectBranch", () => {
    it("narrows to the branch and resets to page 1", () => {
      service.initialize();
      service.setPage(3);

      service.selectBranch(2);

      expect(repo.last).toEqual({ branchId: 2, pageNumber: 1, pageSize: CARD_REFUNDS_PAGE_SIZE });
      expect(service.branchId()).toBe(2);
    });

    it("does nothing if the branch is already selected (no extra reload)", () => {
      service.initialize();
      service.selectBranch(undefined); // already "every branch"

      expect(repo.queries).toHaveLength(1);
    });
  });

  describe("setPage", () => {
    it("reloads with the new page, keeping the branch filter", () => {
      service.initialize();
      service.selectBranch(2);

      service.setPage(4);

      expect(repo.last).toEqual({ branchId: 2, pageNumber: 4, pageSize: CARD_REFUNDS_PAGE_SIZE });
    });
  });

  describe("retry", () => {
    it("locks the row while in flight, then unlocks it, toasts, and reloads", () => {
      const inFlight = new Subject<ApiResponse<null>>();
      repo.retryWith = () => inFlight;
      service.initialize();

      let resolved = false;
      service.retry(123).subscribe(() => (resolved = true));

      expect(repo.retried).toEqual([123]);
      expect(service.isPending(123)).toBe(true);

      const queriesBefore = repo.queries.length;
      inFlight.next(done());
      inFlight.complete();

      expect(resolved).toBe(true);
      expect(service.isPending(123)).toBe(false);
      expect(success).toHaveBeenCalledWith("CARD_REFUNDS.RETRY_SUCCESS");
      expect(repo.queries.length).toBe(queriesBefore + 1); // reloaded
    });

    it("resolves false (not an error) when Paymob/the server rejects it, and still reloads", () => {
      repo.retryWith = () => throwError(() => new Error("409"));
      service.initialize();

      let result: boolean | undefined;
      service.retry(1).subscribe((v) => (result = v));

      expect(result).toBe(false);
      expect(service.isPending(1)).toBe(false);
    });

    it("steps back a page when the row removed was the last one left on a later page", () => {
      repo.respond = () => of(ok([row(1)], meta({ currentPage: 3, totalCount: 1 })));
      service.initialize();
      service.setPage(3);

      service.retry(1).subscribe();

      expect(repo.last.pageNumber).toBe(2);
    });
  });

  describe("markRefunded", () => {
    it("locks the row, toasts the mark-refunded message, and reloads", () => {
      service.initialize();

      service.markRefunded(55).subscribe();

      expect(repo.marked).toEqual([55]);
      expect(success).toHaveBeenCalledWith("CARD_REFUNDS.MARK_SUCCESS");
    });
  });
});
