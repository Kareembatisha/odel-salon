import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { environment } from "@env/environment";
import { CouponStatus, CouponPayload, DiscountType } from "../model/coupon.model";
import { CouponApiRepository } from "./coupon-api.repository";

const URL = `${environment.apiUrl}/coupons`;
const body: CouponPayload = {
  code: "SUMMER20",
  nameAr: "خصم",
  nameEn: "Summer",
  discountType: DiscountType.Percent,
  discountValue: 20,
  maxDiscountAmount: 50,
  minOrderAmount: 150,
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  usageLimit: 200,
  perCustomerLimit: 1,
  firstBookingOnly: false,
  allBranches: false,
  branchIds: [3, 5],
  bookingTypes: [0, 1],
};

describe("CouponApiRepository", () => {
  let repo: CouponApiRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repo = TestBed.inject(CouponApiRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("GET /coupons with the query as params, statuses repeated", () => {
    repo
      .getCoupons({
        pageNumber: 1,
        pageSize: 10,
        search: "sum",
        statuses: [CouponStatus.Ended, CouponStatus.LimitReached],
        branchId: 3,
      })
      .subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.method).toBe("GET");
    expect(req.request.params.get("search")).toBe("sum");
    expect(req.request.params.getAll("statuses")).toEqual(["2", "3"]);
    expect(req.request.params.get("branchId")).toBe("3");
    req.flush({});
  });

  it("GET /coupons/{id}", () => {
    repo.getCouponById(14).subscribe();

    const req = http.expectOne(`${URL}/14`);
    expect(req.request.method).toBe("GET");
    req.flush({});
  });

  it("POST /coupons with the JSON body", () => {
    repo.createCoupon(body).subscribe();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual(body);
    req.flush({});
  });

  it("PUT /coupons/{id} with the same body", () => {
    repo.updateCoupon(14, body).subscribe();

    const req = http.expectOne(`${URL}/14`);
    expect(req.request.method).toBe("PUT");
    expect(req.request.body).toEqual(body);
    req.flush({});
  });

  it("PATCH /coupons/{id}/toggle-status with no body", () => {
    repo.toggleCouponStatus(14).subscribe();

    const req = http.expectOne(`${URL}/14/toggle-status`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toBeNull();
    req.flush({});
  });

  it("DELETE /coupons with { ids } in the body", () => {
    repo.deleteCoupons({ ids: [14, 9] }).subscribe();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe("DELETE");
    expect(req.request.body).toEqual({ ids: [14, 9] });
    req.flush({});
  });
});
