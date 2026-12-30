import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { firstValueFrom } from "rxjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";

import { environment } from "@env/environment";
import { CouponApiRepository } from "../repository/coupon-api.repository";
import { CouponMockRepository } from "../repository/coupon-mock.repository";
import { CouponDetailsSchema, CouponListItemSchema } from "./coupon.schema";

describe("coupon schemas", () => {
  afterEach(() => vi.restoreAllMocks());

  // Catches a schema that is stricter than the data the app really handles (false warnings).
  it("match every coupon the mock serves", async () => {
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const repo = TestBed.inject(CouponMockRepository);
    const list = await firstValueFrom(repo.getCoupons({ pageNumber: 1, pageSize: 100 }));

    expect(list.data!.length).toBeGreaterThan(0);
    expect(z.safeParse(z.array(CouponListItemSchema), list.data).error?.issues).toBeUndefined();
    for (const item of list.data!) {
      const res = await firstValueFrom(repo.getCouponById(item.id));
      expect(z.safeParse(CouponDetailsSchema, res.data).error?.issues).toBeUndefined();
    }
  }, 30000);

  it("warn, naming the row and field, when the API sends a wrong value", () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const http = TestBed.inject(HttpTestingController);
    const row = {
      id: 1,
      code: "SAVE20",
      nameAr: "خصم",
      nameEn: "Save",
      discountType: 0,
      discountValue: 20,
      maxDiscountAmount: null,
      minOrderAmount: null,
      startDate: "2026-12-01",
      endDate: null,
      usageLimit: null,
      perCustomerLimit: null,
      firstBookingOnly: false,
      usedCount: 0,
      allBranches: true,
      bookingTypes: [0],
      status: 0,
      stoppedAt: null,
    };

    TestBed.inject(CouponApiRepository)
      .getCoupons({ pageNumber: 1, pageSize: 100 })
      .subscribe();
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/coupons`)
      .flush({ status: true, data: [{ ...row, status: 9 }] });
    http.verify();

    expect(warn.mock.calls).toEqual([["[shape] coupons → 0.status: invalid_value"]]);
  });
});
