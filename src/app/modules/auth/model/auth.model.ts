/**
 * auth.model.ts
 *
 * Data contracts for the Authentication module.
 * Mirrors `Authentication_Contract_Api.md` 1:1 — field names/casing/shape
 * must stay in sync with the backend contract. Consumed by:
 *   - repository/*  (HTTP + mock implementations)
 *   - service/auth.service.ts (business logic)
 *   - pages/*        (forms, view state)
 */
import type * as z from "zod/mini";

import type {
  AuthTokensSchema,
  AuthUserSchema,
  LoginDataSchema,
  RefreshDataSchema,
} from "./auth.schema";

// ── Shared ─────────────────────────────────────────────────────────────────

/**
 * The signed-in user. `imageUrl` comes with /login (null when there is no photo).
 * The Profile page keeps it — together with fullName/email — in sync with the
 * header through AuthService.patchCurrentUser() after every profile update.
 */
export type AuthUser = z.infer<typeof AuthUserSchema>;

export type AuthTokens = z.infer<typeof AuthTokensSchema>;

// ── POST /login ─────────────────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;
}

export type LoginResponseData = z.infer<typeof LoginDataSchema>;

// ── POST /auth/logout ────────────────────────────────────────────────────

export interface LogoutRequest {
  refreshToken: string;
}

// LogoutResponse data is always null — no dedicated interface needed.

// ── POST /auth/refresh-token ─────────────────────────────────────────────

export interface RefreshTokenRequest {
  refreshToken: string;
}

/**
 * The backend may not rotate the refresh token on every call and returns null in
 * that case — the stored one must then be kept, never overwritten with null.
 * Role and permissions come back too, so a role edit applies on the next refresh.
 */
export type RefreshTokenResponseData = z.infer<typeof RefreshDataSchema>;

// ── PATCH /auth/password/change ──────────────────────────────────────────

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  newPasswordConfirmation: string;
}

// ChangePasswordResponse data is always null — no dedicated interface needed.

// ── POST /auth/password/forgot ───────────────────────────────────────────

export interface ForgotPasswordRequest {
  email: string;
}

export interface ForgotPasswordResponseData {
  email: string;
}

// ── POST /auth/password/verify ───────────────────────────────────────────

export interface VerifyPasswordCodeRequest {
  email: string;
  code: string;
}

export interface VerifyPasswordCodeResponseData {
  email: string;
  token: string;
}

// ── PATCH /auth/password/reset ───────────────────────────────────────────

export interface ResetPasswordRequest {
  email: string;
  token: string;
  newPassword: string;
  newPasswordConfirmation: string;
}

// ResetPasswordResponse data is always null — no dedicated interface needed.
