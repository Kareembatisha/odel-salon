import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { Router, provideRouter } from "@angular/router";
import { TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_REPOSITORY } from "../../modules/auth/repository/auth.repository";
import { AuthService } from "../../modules/auth/service/auth.service";
import { ErrorLoggingService } from "../services/error-logging.service";
import { NotificationService } from "../services/notification.service";
import { errorInterceptor } from "./error.interceptor";

describe("errorInterceptor — localized toasts", () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let warning: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: {} },
        { provide: AUTH_REPOSITORY, useValue: {} },
        { provide: ErrorLoggingService, useValue: { logHttpError: () => undefined } },
      ],
    });

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("ar", {
      VALIDATION_FIELDS: { AllowsVip: "كراسي VIP" },
      ERRORS: { RETRY_AFTER: "حاول مرة أخرى بعد {{seconds}} ثانية", RATE_LIMITED: "طلبات كثيرة" },
    });
    translate.setTranslation("en", {
      VALIDATION_FIELDS: { AllowsVip: "VIP chairs" },
      ERRORS: { RETRY_AFTER: "Try again in {{seconds}}s" },
    });

    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    warning = vi.spyOn(TestBed.inject(NotificationService), "warning");
  });

  function fail(status: number, body: object, headers: Record<string, string> = {}) {
    http.get("/api/x").subscribe({ error: () => undefined });
    backend.expectOne("/api/x").flush(body, { status, statusText: "x", headers });
  }

  it("shows the translated field label with the server message as detail (Arabic)", () => {
    TestBed.inject(TranslateService).use("ar");
    fail(400, { errors: { AllowsVip: "أضف كرسيًا نشطًا من هذا النوع." } });

    expect(warning).toHaveBeenCalledWith("كراسي VIP", "أضف كرسيًا نشطًا من هذا النوع.");
  });

  it("shows the English label in English", () => {
    TestBed.inject(TranslateService).use("en");
    fail(400, { errors: { AllowsVip: "Add an active chair." } });

    expect(warning).toHaveBeenCalledWith("VIP chairs", "Add an active chair.");
  });

  it("falls back to a humanized field name when there is no translation for it", () => {
    TestBed.inject(TranslateService).use("ar");
    fail(400, { errors: { SomeNewField: "msg" } });

    expect(warning).toHaveBeenCalledWith("Some New Field", "msg");
  });

  it("shows the server message of a 409 as sent (already localized by Accept-Language)", () => {
    const notify = TestBed.inject(NotificationService);
    const spy = vi.spyOn(notify, "warning");
    fail(409, { message: "لا يمكن حذف «مدينة نصر» لأن به 3 كرسي." });

    expect(spy).toHaveBeenCalledWith("لا يمكن حذف «مدينة نصر» لأن به 3 كرسي.");
  });

  it('translates the rate-limit "try again" detail', () => {
    TestBed.inject(TranslateService).use("ar");
    fail(429, {}, { "Retry-After": "30" });

    expect(warning).toHaveBeenCalledWith("ERRORS.RATE_LIMITED", "حاول مرة أخرى بعد 30 ثانية");
  });
});

describe("errorInterceptor — 401 silent refresh", () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;
  let authService: { applyRefreshedSession: ReturnType<typeof vi.fn>; clearSession: ReturnType<typeof vi.fn> };
  let authRepository: { refreshToken: ReturnType<typeof vi.fn> };

  function refreshedResponse() {
    return {
      status: true,
      statusCode: 200,
      message: "ok",
      errors: null,
      meta: null,
      data: { accessToken: "new-token", refreshToken: "new-refresh", role: "Admin", permissions: [] },
    };
  }

  beforeEach(() => {
    localStorage.setItem("odl_refresh_token", "stale-refresh-token");

    authService = { applyRefreshedSession: vi.fn(), clearSession: vi.fn() };
    authRepository = { refreshToken: vi.fn() };

    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authService },
        { provide: AUTH_REPOSITORY, useValue: authRepository },
        { provide: ErrorLoggingService, useValue: { logHttpError: () => undefined } },
      ],
    });

    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, "navigate").mockResolvedValue(true);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("silently refreshes the token and retries the original request on a 401", () => {
    authRepository.refreshToken.mockReturnValue(of(refreshedResponse()));

    const onNext = vi.fn();
    http.get("/api/x").subscribe({ next: onNext });

    backend.expectOne("/api/x").flush(null, { status: 401, statusText: "Unauthorized" });
    const retried = backend.expectOne("/api/x");
    expect(retried.request.headers.get("Authorization")).toBe("Bearer new-token");
    retried.flush({ ok: true });

    expect(onNext).toHaveBeenCalled();
    expect(authService.applyRefreshedSession).toHaveBeenCalledWith("new-token", "new-refresh", "Admin", []);
    expect(authService.clearSession).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalledWith(["/login"]);
  });

  it("does not force a logout when the refresh succeeds but the retried request still fails", () => {
    authRepository.refreshToken.mockReturnValue(of(refreshedResponse()));

    const onError = vi.fn();
    http.get("/api/x").subscribe({ error: onError });

    backend.expectOne("/api/x").flush(null, { status: 401, statusText: "Unauthorized" });
    // The refresh itself succeeded (session should be considered valid) —
    // but the retried request fails for an unrelated reason (e.g. a plain
    // 500). This must propagate as a normal request error, not a logout.
    backend.expectOne("/api/x").flush(null, { status: 500, statusText: "Server Error" });

    expect(onError).toHaveBeenCalled();
    expect(authService.applyRefreshedSession).toHaveBeenCalled();
    expect(authService.clearSession).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalledWith(["/login"]);
  });

  it("forces a logout when the refresh call itself fails", () => {
    authRepository.refreshToken.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 401 })),
    );

    const onError = vi.fn();
    http.get("/api/x").subscribe({ error: onError });

    backend.expectOne("/api/x").flush(null, { status: 401, statusText: "Unauthorized" });

    expect(onError).toHaveBeenCalled();
    expect(authService.clearSession).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(["/login"]);
  });
});
