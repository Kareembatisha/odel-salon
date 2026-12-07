import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { environment } from "@env/environment";
import { ExportFormat, ReportPeriod } from "../model/report.model";
import { ReportApiRepository } from "./report-api.repository";

const URL = `${environment.apiUrl}/reports`;

describe("ReportApiRepository", () => {
  let repo: ReportApiRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repo = TestBed.inject(ReportApiRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("GET /reports with the filters as params", () => {
    repo
      .getReport({
        period: ReportPeriod.Custom,
        branchId: 1,
        type: 0,
        from: "2026-10-01",
        to: "2026-10-18",
      })
      .subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.method).toBe("GET");
    expect(req.request.params.get("period")).toBe("4");
    expect(req.request.params.get("branchId")).toBe("1");
    expect(req.request.params.get("type")).toBe("0");
    expect(req.request.params.get("from")).toBe("2026-10-01");
    req.flush({});
  });

  it("GET /reports/barbers with the barber table's own branch", () => {
    repo.getBarberReport({ period: ReportPeriod.Last30Days, branchId: 4 }).subscribe();

    const req = http.expectOne((r) => r.url === `${URL}/barbers`);
    expect(req.request.method).toBe("GET");
    expect(req.request.params.get("branchId")).toBe("4");
    req.flush({});
  });

  it("GET /reports/export as a blob, with the format and the barber branch", async () => {
    const result = firstValueFrom(
      repo.exportReport({
        period: ReportPeriod.Last30Days,
        format: ExportFormat.Pdf,
        barberBranchId: 1,
      }),
    );

    const req = http.expectOne((r) => r.url === `${URL}/export`);
    expect(req.request.method).toBe("GET");
    expect(req.request.responseType).toBe("blob");
    expect(req.request.params.get("format")).toBe("1");
    expect(req.request.params.get("barberBranchId")).toBe("1");
    req.flush(new Blob(["pdf"]), {
      headers: {
        "Content-Disposition": "attachment; filename=OdelSalon_Report_2026-09-19_2026-10-18.pdf",
      },
    });

    const file = await result;
    expect(file.blob.size).toBe(3);
    expect(file.filename).toBe("OdelSalon_Report_2026-09-19_2026-10-18.pdf");
  });

  it("gives a null filename when the header is missing (the service builds one)", async () => {
    const result = firstValueFrom(
      repo.exportReport({ period: ReportPeriod.Today, format: ExportFormat.Excel }),
    );

    http.expectOne((r) => r.url === `${URL}/export`).flush(new Blob(["x"]));

    expect((await result).filename).toBeNull();
  });
});
