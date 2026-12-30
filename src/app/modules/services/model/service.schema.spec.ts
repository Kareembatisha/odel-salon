import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { firstValueFrom } from "rxjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";

import { MockDb } from "@core/mock/mock-db";
import { environment } from "@env/environment";
import { ServiceApiRepository } from "../repository/service-api.repository";
import { ServiceMockRepository } from "../repository/service-mock.repository";
import { ServiceDetailsSchema, ServiceListItemSchema } from "./service.schema";

describe("service schemas", () => {
  afterEach(() => vi.restoreAllMocks());

  // Catches a schema that is stricter than the data the app really handles (false warnings).
  it("match every service the mock serves, in every branch", async () => {
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const repo = TestBed.inject(ServiceMockRepository);
    const db = TestBed.inject(MockDb);

    for (const branch of db.branches) {
      const list = await firstValueFrom(
        repo.getServices({ branchId: branch.id, pageNumber: 1, pageSize: 100 }),
      );
      expect(z.safeParse(z.array(ServiceListItemSchema), list.data).error?.issues).toBeUndefined();
    }

    const [first] = db.services;
    const details = await firstValueFrom(repo.getServiceById(first.id));
    expect(z.safeParse(ServiceDetailsSchema, details.data).error?.issues).toBeUndefined();
  }, 15000);

  it("warn, naming the row and field, when a price arrives as text", () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const http = TestBed.inject(HttpTestingController);
    const row = {
      id: 1,
      nameAr: "قص",
      nameEn: "Haircut",
      pricing: {
        isPriced: true,
        durationMinutes: 30,
        regularPrice: "120",
        vipPrice: 150,
        isHomeAvailable: false,
        homePrice: null,
        isActive: true,
      },
    };

    TestBed.inject(ServiceApiRepository)
      .getServices({ branchId: 1, pageNumber: 1, pageSize: 20 })
      .subscribe();
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/services`)
      .flush({ status: true, data: [row] });
    http.verify();

    expect(warn.mock.calls).toEqual([["[shape] services → 0.pricing.regularPrice: expected number"]]);
  });
});
