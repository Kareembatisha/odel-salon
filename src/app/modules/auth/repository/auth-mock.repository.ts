import { Injectable } from "@angular/core";
import { Observable, delay, of, throwError } from "rxjs";

import { ApiResponse } from "@shared/model/api_response.model";
import {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponseData,
  LoginRequest,
  LoginResponseData,
  LogoutRequest,
  RefreshTokenRequest,
  RefreshTokenResponseData,
  ResetPasswordRequest,
  VerifyPasswordCodeRequest,
  VerifyPasswordCodeResponseData,
} from "../model/auth.model";

import { IAuthRepository } from "./auth.repository";
import { MOCK_DELAY_MS, displayName, persistedEmail, sessionFor } from "../utils/auth-mock.util";

let MOCK_EMAIL = "admin@odel.com";

/**
 * AuthMockRepository
 *
 * Drop-in replacement for AuthApiRepository — same interface, same
 * ApiResponse<T> envelope, but resolves against static fixtures instead of
 * a live backend. Lets the frontend team build and demo auth flows before
 * the API is ready, just by flipping `environment.useMock`.
 */
@Injectable({ providedIn: "root" })
export class AuthMockRepository implements IAuthRepository {
  login(payload: LoginRequest): Observable<ApiResponse<LoginResponseData>> {
    if (payload.password.length < 6) {
      return throwError(() => ({
        error: {
          status: false,
          statusCode: 422,
          message: "Validation failed.",
          data: null,
          meta: null,
          errors: { password: "AUTH.PASSWORD_MIN" },
        },
      })).pipe(delay(MOCK_DELAY_MS));
    }

    MOCK_EMAIL = payload.email;
    return of<ApiResponse<LoginResponseData>>({
      status: true,
      statusCode: 200,
      message: "Login successful",
      errors: null,
      meta: null,
      data: {
        user: {
          id: 1,
          fullName: displayName(payload.email),
          email: payload.email,
          imageUrl: null,
        },
        tokens: {
          accessToken: "mock-access-token.eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
          refreshToken: "mock-refresh-token.uY29tIiwianR",
        },
        role: sessionFor(MOCK_EMAIL).role,
        permissions: sessionFor(MOCK_EMAIL).permissions,
      },
    }).pipe(delay(MOCK_DELAY_MS));
  }

  logout(_payload: LogoutRequest): Observable<ApiResponse<null>> {
    return of<ApiResponse<null>>({
      status: true,
      statusCode: 200,
      message: "Logout successful",
      errors: null,
      meta: null,
      data: null,
    }).pipe(delay(MOCK_DELAY_MS));
  }

  refreshToken(_payload: RefreshTokenRequest): Observable<ApiResponse<RefreshTokenResponseData>> {
    return of<ApiResponse<RefreshTokenResponseData>>({
      status: true,
      statusCode: 200,
      message: "Token refreshed successfully.",
      errors: null,
      meta: null,
      data: {
        accessToken: "mock-access-token.refreshed",
        refreshToken: "mock-refresh-token.refreshed",
        role: sessionFor(persistedEmail(MOCK_EMAIL)).role,
        permissions: sessionFor(persistedEmail(MOCK_EMAIL)).permissions,
      },
    }).pipe(delay(MOCK_DELAY_MS));
  }

  changePassword(_payload: ChangePasswordRequest): Observable<ApiResponse<null>> {
    return of<ApiResponse<null>>({
      status: true,
      statusCode: 200,
      message: "Password changed successfully.",
      errors: null,
      meta: null,
      data: null,
    }).pipe(delay(MOCK_DELAY_MS));
  }

  forgotPassword(
    payload: ForgotPasswordRequest,
  ): Observable<ApiResponse<ForgotPasswordResponseData>> {
    return of<ApiResponse<ForgotPasswordResponseData>>({
      status: true,
      statusCode: 200,
      message: "Verification code sent successfully.",
      errors: null,
      meta: null,
      data: { email: payload.email },
    }).pipe(delay(MOCK_DELAY_MS));
  }

  verifyPasswordCode(
    payload: VerifyPasswordCodeRequest,
  ): Observable<ApiResponse<VerifyPasswordCodeResponseData>> {
    if (payload.code !== "123456") {
      return throwError(() => ({
        error: {
          status: false,
          statusCode: 422,
          message: "Invalid code.",
          data: null,
          meta: null,
          errors: { code: "AUTH.OTP_INVALID" },
        },
      })).pipe(delay(MOCK_DELAY_MS));
    }

    return of<ApiResponse<VerifyPasswordCodeResponseData>>({
      status: true,
      statusCode: 200,
      message: "Code verified successfully.",
      errors: null,
      meta: null,
      data: {
        email: payload.email,
        token: "e7a36439cc1a410b5656b33d991b2657d3b400aed9ef07ddb87eec28103e1df2",
      },
    }).pipe(delay(MOCK_DELAY_MS));
  }

  resetPassword(_payload: ResetPasswordRequest): Observable<ApiResponse<null>> {
    return of<ApiResponse<null>>({
      status: true,
      statusCode: 200,
      message: "Password reset successfully.",
      errors: null,
      meta: null,
      data: null,
    }).pipe(delay(MOCK_DELAY_MS));
  }
}
