import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { environment } from "@env/environment";
import { SupportInfo, SupportMessageStatus } from "../model/support.model";
import { SupportApiRepository } from "./support-api.repository";

const INFO_URL = `${environment.apiUrl}/settings/support`;
const URL = `${environment.apiUrl}/support-messages`;

describe("SupportApiRepository", () => {
  let repo: SupportApiRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repo = TestBed.inject(SupportApiRepository);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("GET /settings/support", () => {
    repo.getInfo().subscribe();
    const req = http.expectOne(INFO_URL);
    expect(req.request.method).toBe("GET");
    req.flush({});
  });

  it("PUT /settings/support with the whole form", () => {
    const payload = { phone: "19999", social: { x: null } } as unknown as SupportInfo;
    repo.updateInfo(payload).subscribe();

    const req = http.expectOne(INFO_URL);
    expect(req.request.method).toBe("PUT");
    expect(req.request.body).toEqual(payload);
    req.flush({});
  });

  it("GET /support-messages with the status, search and paging", () => {
    repo
      .getMessages({
        status: SupportMessageStatus.New,
        search: "Ahmed",
        pageNumber: 2,
        pageSize: 10,
      })
      .subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.method).toBe("GET");
    expect(req.request.params.get("status")).toBe("0");
    expect(req.request.params.get("search")).toBe("Ahmed");
    expect(req.request.params.get("pageNumber")).toBe("2");
    expect(req.request.params.get("pageSize")).toBe("10");
    req.flush({});
  });

  it("leaves out the status for All and an empty search", () => {
    repo.getMessages({ pageNumber: 1, pageSize: 10 }).subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.params.has("status")).toBe(false);
    expect(req.request.params.has("search")).toBe(false);
    req.flush({});
  });

  it("PATCH /support-messages/handled with the ids", () => {
    repo.markHandled({ ids: [14, 15] }).subscribe();

    const req = http.expectOne(`${URL}/handled`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ ids: [14, 15] });
    req.flush({});
  });

  it("DELETE /support-messages with the ids as a JSON body", () => {
    repo.deleteMessages({ ids: [11, 14] }).subscribe();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe("DELETE");
    expect(req.request.body).toEqual({ ids: [11, 14] });
    req.flush({});
  });
});
