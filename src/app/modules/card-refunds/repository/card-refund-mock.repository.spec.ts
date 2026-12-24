import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../../assets/i18n/en.json";
import { MockBooking, MockDb } from "@core/mock/mock-db";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { CardPaymentStatus, PaymentMethod, RefundStatus } from "../../bookings/model/booking.model";
import { FailedCardRefund } from "../model/card-refund.model";
import { CardRefundMockRepository } from "./card-refund-mock.repository";

// 12:00 in Cairo (UTC+2 in November) — matches the seed's own reference time.
const NOW = new Date("2026-11-13T10:00:00Z");

describe("CardRefundMockRepository", () => {
  let repo: CardRefundMockRepository;
  let db: MockDb;
  let warning: ReturnType<typeof vi.spyOn>;

  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }

  async function failure(obs: Observable<unknown>): Promise<{ status: number; message: string }> {
    try {
      await settle(obs);
    } catch (e) {
      return e as { status: number; message: string };
    }
    throw new Error("expected the call to fail");
  }

  const stored = (id: number): MockBooking => db.bookings.find((b) => b.id === id)!;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
    repo = TestBed.inject(CardRefundMockRepository);
    db = TestBed.inject(MockDb);
    warning = vi.spyOn(TestBed.inject(NotificationService), "warning");
  });

  afterEach(() => vi.useRealTimers());

  describe("getFailedCardRefunds", () => {
    it("lists only online payments still owed back (RefundFailed): a manual-only wallet (407) and a card (411)", async () => {
      const res = (await settle(
        repo.getFailedCardRefunds({ pageNumber: 1, pageSize: 20 }),
      )) as ApiResponse<FailedCardRefund[]>;

      expect(res.status).toBe(true);
      expect(res.data).toHaveLength(2);
      const byId = (id: number) => res.data!.find((r) => r.bookingId === id)!;
      expect(byId(411)).toMatchObject({
        bookingNumber: "OD-000411",
        paymentMethod: PaymentMethod.Card,
        manualRefundOnly: false,
      });
      expect(byId(407)).toMatchObject({
        paymentMethod: PaymentMethod.Wallet,
        manualRefundOnly: true,
        cardBrand: "VodafoneCash",
      });
      expect(byId(411).failureMessage).toBeTruthy();
      expect(res.meta!.additionalData).toEqual({
        count: 2,
        amount: res.data!.reduce((t, r) => t + r.amount, 0),
      });
    });

    it("narrows by branch (every seeded booking is branch 1)", async () => {
      const inBranch1 = (await settle(
        repo.getFailedCardRefunds({ pageNumber: 1, pageSize: 20, branchId: 1 }),
      )) as ApiResponse<FailedCardRefund[]>;
      expect(inBranch1.data).toHaveLength(2);

      const inBranch2 = (await settle(
        repo.getFailedCardRefunds({ pageNumber: 1, pageSize: 20, branchId: 2 }),
      )) as ApiResponse<FailedCardRefund[]>;
      expect(inBranch2.data).toHaveLength(0);
      expect(inBranch2.meta!.additionalData).toEqual({ count: 0, amount: 0 });
    });

    it("reports the branch and customer the row belongs to", async () => {
      const res = (await settle(
        repo.getFailedCardRefunds({ pageNumber: 1, pageSize: 20 }),
      )) as ApiResponse<FailedCardRefund[]>;
      const row = res.data![0];

      const booking = stored(row.bookingId);
      const branch = db.branches.find((b) => b.id === booking.branchId)!;
      const customer = db.customers.find((c) => c.id === booking.customerId)!;

      expect(row.branch).toEqual({ id: branch.id, nameAr: branch.nameAr, nameEn: branch.nameEn });
      expect(row.customer.fullName).toBe(customer.fullName);
      expect(row.customer.phoneNumber).toBe(customer.phoneNumber);
    });

    it("paginates (page size 1 splits the seeded rows across pages)", async () => {
      // Add a second failed row so paging has something to split.
      db.bookings.push({
        ...stored(411),
        id: 9201,
        bookingNumber: "OD-009201",
        cardPayment: { ...stored(411).cardPayment!, paymentId: 92010 },
        cardRefundFailedAt: "2026-11-12T09:00:00.000Z",
      });

      const page1 = (await settle(
        repo.getFailedCardRefunds({ pageNumber: 1, pageSize: 1 }),
      )) as ApiResponse<FailedCardRefund[]>;
      expect(page1.data).toHaveLength(1);
      expect(page1.meta!.totalPages).toBe(3);
      expect(page1.meta!.hasNextPage).toBe(true);

      const page2 = (await settle(
        repo.getFailedCardRefunds({ pageNumber: 2, pageSize: 1 }),
      )) as ApiResponse<FailedCardRefund[]>;
      expect(page2.data).toHaveLength(1);
      expect(page2.meta!.hasNextPage).toBe(true);
      expect(page2.data![0].bookingId).not.toBe(page1.data![0].bookingId);
    });
  });

  describe("retryCardRefund", () => {
    it("settles the payment (status Refunded, no longer owed, refund marked Sent)", async () => {
      const before = stored(411);
      const paymentId = before.cardPayment!.paymentId;

      const res = (await settle(repo.retryCardRefund(paymentId))) as ApiResponse<null>;
      expect(res.status).toBe(true);

      const after = stored(411);
      expect(after.cardPayment!.status).toBe(CardPaymentStatus.Refunded);
      expect(after.cardPayment!.failureMessage).toBeNull();
      expect(after.cardRefundFailedAt).toBeNull();
      expect(after.refund!.status).toBe(RefundStatus.Sent);

      // It no longer shows up in the failed list.
      const list = (await settle(
        repo.getFailedCardRefunds({ pageNumber: 1, pageSize: 20 }),
      )) as ApiResponse<FailedCardRefund[]>;
      expect(list.data!.map((r) => r.bookingId)).toEqual([407]);
    });

    it("fails with 404 for an unknown payment id", async () => {
      const err = await failure(repo.retryCardRefund(999999));
      expect(err.status).toBe(404);
      expect(warning).toHaveBeenCalled();
    });

    it("fails with 409 for a payment that isn't waiting on a refund anymore", async () => {
      const paid = stored(401); // Confirmed, paid by Card, never failed.
      const err = await failure(repo.retryCardRefund(paid.cardPayment!.paymentId));
      expect(err.status).toBe(409);
    });
  });

  describe("a manual-only wallet (407)", () => {
    it("can't be retried: 409 — staff refund it in the Paymob dashboard", async () => {
      const err = await failure(repo.retryCardRefund(stored(407).cardPayment!.paymentId));

      expect(err.status).toBe(409);
      expect(stored(407).cardPayment!.status).toBe(CardPaymentStatus.RefundFailed);
    });

    it("can be marked refunded once staff did it there", async () => {
      const res = (await settle(
        repo.markCardRefunded(stored(407).cardPayment!.paymentId),
      )) as ApiResponse<null>;

      expect(res.status).toBe(true);
      expect(stored(407).cardPayment!.status).toBe(CardPaymentStatus.Refunded);
    });
  });

  describe("markCardRefunded", () => {
    it("settles the payment the same way retry does, without touching Paymob", async () => {
      const paymentId = stored(411).cardPayment!.paymentId;

      const res = (await settle(repo.markCardRefunded(paymentId))) as ApiResponse<null>;
      expect(res.status).toBe(true);
      expect(stored(411).cardPayment!.status).toBe(CardPaymentStatus.Refunded);
    });

    it("fails with 404 for an unknown payment id", async () => {
      const err = await failure(repo.markCardRefunded(999999));
      expect(err.status).toBe(404);
    });
  });
});
