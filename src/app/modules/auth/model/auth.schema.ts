/**
 * auth.schema.ts
 *
 * Runtime shape of the session data (login, refresh, stored session). The
 * matching types in `auth.model.ts` are derived from these, so the shape is
 * written once.
 */
import * as z from "zod/mini";

export const AuthUserSchema = z.object({
  id: z.number(),
  fullName: z.string(),
  email: z.string(),
  imageUrl: z.nullish(z.string()),
});

export const AuthTokensSchema = z.object({
  accessToken: z.string().check(z.minLength(1)),
  refreshToken: z.string().check(z.minLength(1)),
});

/** Plain strings, not the permission catalog: a permission the backend adds later is not an error. */
export const PermissionsSchema = z.array(z.string());

export const LoginDataSchema = z.object({
  user: AuthUserSchema,
  tokens: AuthTokensSchema,
  role: z.string(),
  permissions: PermissionsSchema,
});

export const RefreshDataSchema = z.object({
  accessToken: z.string().check(z.minLength(1)),
  // Null when the backend does not rotate the refresh token.
  refreshToken: z.nullable(z.string()),
  role: z.string(),
  permissions: PermissionsSchema,
});
