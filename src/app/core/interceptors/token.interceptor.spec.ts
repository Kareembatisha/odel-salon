import { HttpClient, provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { environment } from "@env/environment";

import { tokenInterceptor } from "./token.interceptor";

const KEY = "odl_access_token";
const API = environment.apiUrl;

describe("tokenInterceptor", () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    ctrl.verify();
    localStorage.clear();
  });

  it("adds the Bearer token to a normal request", () => {
    localStorage.setItem(KEY, "abc123");
    http.get(`${API}/users`).subscribe();

    const req = ctrl.expectOne(`${API}/users`);
    expect(req.request.headers.get("Authorization")).toBe("Bearer abc123");
    req.flush({});
  });

  it("sends no Authorization header when there is no token", () => {
    http.get(`${API}/users`).subscribe();

    const req = ctrl.expectOne(`${API}/users`);
    expect(req.request.headers.has("Authorization")).toBe(false);
    req.flush({});
  });

  it.each([
    "/auth/login",
    "/auth/password/forgot",
    "/auth/password/verify",
    "/auth/password/reset",
    "/auth/refresh-token",
    "/products/public/ABC",
  ])("never attaches the token to the public endpoint %s", (path) => {
    localStorage.setItem(KEY, "abc123");
    const url = `${API}${path}`;
    http.post(url, {}).subscribe();

    const req = ctrl.expectOne(url);
    expect(req.request.headers.has("Authorization")).toBe(false);
    req.flush({});
  });

  it("does not touch the original request headers or body", () => {
    localStorage.setItem(KEY, "abc123");
    http.post(`${API}/chairs`, { name: "R1" }, { headers: { "X-Test": "1" } }).subscribe();

    const req = ctrl.expectOne(`${API}/chairs`);
    expect(req.request.headers.get("X-Test")).toBe("1");
    expect(req.request.body).toEqual({ name: "R1" });
    req.flush({});
  });

  it("never attaches the token to a non-API request (e.g. a same-origin static asset)", () => {
    localStorage.setItem(KEY, "abc123");
    http.get("/assets/i18n/en.json").subscribe();

    const req = ctrl.expectOne("/assets/i18n/en.json");
    expect(req.request.headers.has("Authorization")).toBe(false);
    req.flush({});
  });

  it("never attaches the token to a third-party URL", () => {
    localStorage.setItem(KEY, "abc123");
    http.get("https://example.com/webhook").subscribe();

    const req = ctrl.expectOne("https://example.com/webhook");
    expect(req.request.headers.has("Authorization")).toBe(false);
    req.flush({});
  });
});
