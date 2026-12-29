/**
 * package.schema.ts
 *
 * Runtime shape of the two package reads (GET /packages, GET /packages/{id}). The matching types
 * in `package.model.ts` are derived from these, so the shape is written once.
 */
import * as z from "zod/mini";

/** One service inside a package (names only — prices come from the branch's price table). */
export const PackageServiceRefSchema = z.object({
  serviceId: z.number(),
  nameAr: z.string(),
  nameEn: z.string(),
});

export const PackageListItemSchema = z.object({
  id: z.number(),
  branchId: z.number(),
  nameAr: z.string(),
  nameEn: z.string(),
  regularPrice: z.number(),
  vipPrice: z.number(),
  homePrice: z.nullable(z.number()),
  isActive: z.boolean(),
  services: z.array(PackageServiceRefSchema),
  originalRegularPrice: z.number(),
  originalVipPrice: z.number(),
  originalHomePrice: z.nullable(z.number()),
  durationMinutes: z.number(),
});

export const PackageDetailsSchema = z.extend(PackageListItemSchema, {
  branchNameAr: z.string(),
  branchNameEn: z.string(),
  createdAt: z.string(),
  updatedAt: z.nullable(z.string()),
});
