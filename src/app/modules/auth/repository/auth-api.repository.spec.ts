import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { environment } from "@env/environment";
import { AuthApiRepository } from "./auth-api.repository";

const BASE = `${environment.apiUrl}/auth`;

const LOGIN = {
  user: { id: 7, fullName: "Sara", email: "sara@example.com", imageUrl: null },
  tokens: { accessToken: "acc", refreshToken: "ref" },
  role: "Admin",
  permissions: ["User.View"],
};

const body = (data: unknown) => ({
  status: true,
  statusCode: 200,
  message: "",
  errors: null,
  meta: null,
  data,
});

describe("AuthApiRepository shape check", () => {
  let repo: AuthApiRepository;
  let http: HttpTestingController;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repo = TestBed.inject(AuthApiRepository);
    http = TestBed.inject(HttpTestingController);
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function login(data: unknown) {
    const result = firstValueFrom(repo.login({ email: "a@b.com", password: "pw" }));
    http.expectOne(`${BASE}/login`).flush(body(data));
    return result;
  }

  it("is quiet on a correct login response", async () => {
    await login(LOGIN);
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns on a wrong login response and still returns it", async () => {
    const res = await login({ ...LOGIN, permissions: "User.View" });
    expect(res.data?.permissions).toBe("User.View");
    expect(warn).toHaveBeenCalledOnce();
  });

  it("accepts a refresh that does not rotate the refresh token", async () => {
    const result = firstValueFrom(repo.refreshToken({ refreshToken: "ref" }));
    http
      .expectOne(`${BASE}/refresh-token`)
      .flush(body({ accessToken: "a2", refreshToken: null, role: "Admin", permissions: [] }));
    await result;
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns when a refresh response has no role", async () => {
    const result = firstValueFrom(repo.refreshToken({ refreshToken: "ref" }));
    http
      .expectOne(`${BASE}/refresh-token`)
      .flush(body({ accessToken: "a2", refreshToken: null, permissions: [] }));
    await result;
    expect(warn).toHaveBeenCalledOnce();
  });
});
