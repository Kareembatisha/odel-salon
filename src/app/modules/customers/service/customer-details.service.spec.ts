import { TestBed } from "@angular/core/testing";
import { Observable, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { CustomerDetails, CustomerPointsEntry, PointsEntryType } from "../model/customer.model";
import { CUSTOMER_REPOSITORY } from "../repository/customer.repository";
import { CustomerDetailsService } from "./customer-details.service";

const customer = (): CustomerDetails => ({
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
  latestBookings: [],
  pointsBalance: 300,
});

const envelope = <T>(over: Partial<ApiResponse<T>>): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data: null,
  ...over,
});

describe("CustomerDetailsService", () => {
  let service: CustomerDetailsService;
  let repo: {
    getCustomerById: (id: number) => Observable<ApiResponse<CustomerDetails>>;
    getCustomerPoints: (
      id: number,
      q: { pageNumber: number; pageSize: number },
    ) => Observable<ApiResponse<CustomerPointsEntry[]>>;
  };

  const read = () => new Promise((resolve) => service.getCustomer(1203).subscribe(resolve));

  beforeEach(() => {
    repo = {
      getCustomerById: () => of(envelope<CustomerDetails>({ data: customer() })),
      getCustomerPoints: () => of(envelope<CustomerPointsEntry[]>({ data: [] })),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: CUSTOMER_REPOSITORY, useValue: repo }],
    });
    service = TestBed.inject(CustomerDetailsService);
  });

  it("returns the customer", async () => {
    expect(await read()).toEqual({ kind: "ok", customer: customer() });
  });

  it("tells a missing customer apart: a status:false 404 body, or an HTTP 404", async () => {
    repo.getCustomerById = () => of(envelope<CustomerDetails>({ status: false, statusCode: 404 }));
    expect(await read()).toEqual({ kind: "notFound" });

    repo.getCustomerById = () => throwError(() => ({ status: 404 }));
    expect(await read()).toEqual({ kind: "notFound" });
  });

  it("calls any other failure 'failed' (so the page offers a retry)", async () => {
    repo.getCustomerById = () => throwError(() => ({ status: 500 }));
    expect(await read()).toEqual({ kind: "failed" });

    repo.getCustomerById = () => of(envelope<CustomerDetails>({ status: false, statusCode: 500 }));
    expect(await read()).toEqual({ kind: "failed" });
  });

  it("calls a successful answer without data 'failed'", async () => {
    repo.getCustomerById = () => of(envelope<CustomerDetails>({ data: null }));

    expect(await read()).toEqual({ kind: "failed" });
  });

  describe("getPoints", () => {
    const readPoints = () =>
      new Promise((resolve) => service.getPoints(1203, 2, 10).subscribe(resolve));

    it("returns the page, its meta and the balance from meta.additionalData", async () => {
      const entry: CustomerPointsEntry = {
        id: 40,
        type: PointsEntryType.Redeemed,
        points: -300,
        bookingId: 482,
        bookingNumber: "OD-000482",
        expiresAt: null,
        createdAt: "2026-11-28T10:19:40Z",
      };
      const meta = {
        currentPage: 2,
        pageSize: 10,
        totalPages: 2,
        totalCount: 11,
        hasPreviousPage: true,
        hasNextPage: false,
        additionalData: { balance: 120 },
      };
      let asked: unknown;
      repo.getCustomerPoints = (id, q) => {
        asked = { id, ...q };
        return of(envelope<CustomerPointsEntry[]>({ data: [entry], meta }));
      };

      expect(await readPoints()).toEqual({ kind: "ok", entries: [entry], meta, balance: 120 });
      expect(asked).toEqual({ id: 1203, pageNumber: 2, pageSize: 10 });
    });

    it("tells a missing customer apart (404), and any other failure", async () => {
      repo.getCustomerPoints = () =>
        of(envelope<CustomerPointsEntry[]>({ status: false, statusCode: 404 }));
      expect(await readPoints()).toEqual({ kind: "notFound" });

      repo.getCustomerPoints = () => throwError(() => ({ status: 404 }));
      expect(await readPoints()).toEqual({ kind: "notFound" });

      repo.getCustomerPoints = () => throwError(() => ({ status: 500 }));
      expect(await readPoints()).toEqual({ kind: "failed" });
    });
  });
});
