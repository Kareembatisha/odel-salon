import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { firstValueFrom } from "rxjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";

import { environment } from "@env/environment";
import { PackageApiRepository } from "../repository/package-api.repository";
import { PackageMockRepository } from "../repository/package-mock.repository";
import { PackageDetailsSchema, PackageListItemSchema } from "./package.schema";

describe("package schemas", () => {
  afterEach(() => vi.restoreAllMocks());

  // Catches a schema that is stricter than the data the app really handles (false warnings).
  it("match every package the mock serves", async () => {
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const repo = TestBed.inject(PackageMockRepository);
    const list = await firstValueFrom(repo.getPackages({ branchId: 1, pageNumber: 1, pageSize: 100 }));

    expect(list.data!.length).toBeGreaterThan(0);
    expect(z.safeParse(z.array(PackageListItemSchema), list.data).error?.issues).toBeUndefined();
    for (const item of list.data!) {
      const res = await firstValueFrom(repo.getPackageById(item.id));
      expect(z.safeParse(PackageDetailsSchema, res.data).error?.issues).toBeUndefined();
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
      branchId: 1,
      nameAr: "باقة",
      nameEn: "Package",
      regularPrice: 100,
      vipPrice: 150,
      homePrice: null,
      isActive: true,
      services: [],
      originalRegularPrice: 120,
      originalVipPrice: 170,
      originalHomePrice: null,
      durationMinutes: 45,
    };

    TestBed.inject(PackageApiRepository)
      .getPackages({ branchId: 1, pageNumber: 1, pageSize: 100 })
      .subscribe();
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/packages`)
      .flush({ status: true, data: [{ ...row, regularPrice: "100" }] });
    http.verify();

    expect(warn.mock.calls).toEqual([["[shape] packages → 0.regularPrice: expected number"]]);
  });
});
