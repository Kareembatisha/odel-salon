import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { environment } from "@env/environment";
import { ReviewTab } from "../model/review.model";
import { ReviewApiRepository } from "./review-api.repository";

const URL = `${environment.apiUrl}/reviews`;

describe("ReviewApiRepository", () => {
  let repo: ReviewApiRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repo = TestBed.inject(ReviewApiRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("GET /reviews with the query as params", () => {
    repo
      .getReviews({
        tab: ReviewTab.Hidden,
        branchId: 1,
        stars: 2,
        lowRatingOnly: true,
        pageNumber: 1,
        pageSize: 10,
      })
      .subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.method).toBe("GET");
    expect(req.request.params.get("tab")).toBe("2");
    expect(req.request.params.get("branchId")).toBe("1");
    expect(req.request.params.get("stars")).toBe("2");
    expect(req.request.params.get("lowRatingOnly")).toBe("true");
    req.flush({});
  });

  it("PATCH /reviews/hide with { ids, note }", () => {
    repo.hideReviews({ ids: [37, 38], note: "Offensive language" }).subscribe();

    const req = http.expectOne(`${URL}/hide`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ ids: [37, 38], note: "Offensive language" });
    req.flush({});
  });

  it("PATCH /reviews/reports/dismiss with { ids }", () => {
    repo.dismissReports({ ids: [412, 405] }).subscribe();

    const req = http.expectOne(`${URL}/reports/dismiss`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ ids: [412, 405] });
    req.flush({});
  });

  it("PATCH /reviews/show with { ids }", () => {
    repo.showReviews({ ids: [37] }).subscribe();

    const req = http.expectOne(`${URL}/show`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ ids: [37] });
    req.flush({});
  });
});
