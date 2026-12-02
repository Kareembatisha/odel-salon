import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { environment } from "@env/environment";
import { toDraft, toUpdatePayload } from "../utils/settings-payload.util";
import { settingsFixture } from "../utils/settings.fixture";
import { SettingsApiRepository } from "./settings-api.repository";

const URL = `${environment.apiUrl}/settings`;

describe("SettingsApiRepository", () => {
  let repo: SettingsApiRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repo = TestBed.inject(SettingsApiRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("GET /settings", () => {
    repo.getSettings().subscribe();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe("GET");
    req.flush({});
  });

  it("PUT /settings with the whole page and no read-only field", () => {
    const body = toUpdatePayload(toDraft(settingsFixture()));
    repo.updateSettings(body).subscribe();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe("PUT");
    expect(req.request.body).toBe(body);
    expect(req.request.body).not.toHaveProperty("cancellationCutoffMinutes");
    expect(req.request.body).not.toHaveProperty("updatedAt");
    req.flush({});
  });

  it("GET /settings/policies", () => {
    repo.getPolicies().subscribe();

    const req = http.expectOne(`${URL}/policies`);
    expect(req.request.method).toBe("GET");
    req.flush({});
  });

  it("PUT /settings/policies with all four fields", () => {
    const body = {
      termsAr: "<p>أ</p>",
      termsEn: "<p>T</p>",
      privacyPolicyAr: "",
      privacyPolicyEn: null,
    };
    repo.updatePolicies(body).subscribe();

    const req = http.expectOne(`${URL}/policies`);
    expect(req.request.method).toBe("PUT");
    expect(req.request.body).toEqual(body);
    req.flush({});
  });
});
