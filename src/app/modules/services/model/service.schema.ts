/**
 * service.schema.ts
 *
 * Runtime shape of the two service reads (GET /services, GET /services/{id}). The matching types
 * in `service.model.ts` are derived from these, so the shape is written once.
 */
import * as z from "zod/mini";

export const ServicePricingSchema = z.object({
  isPriced: z.boolean(),
  durationMinutes: z.nullable(z.number()),
  regularPrice: z.nullable(z.number()),
  vipPrice: z.nullable(z.number()),
  isHomeAvailable: z.boolean(),
  homePrice: z.nullable(z.number()),
  isActive: z.boolean(),
});

export const ServiceListItemSchema = z.object({
  id: z.number(),
  nameAr: z.string(),
  nameEn: z.string(),
  pricing: ServicePricingSchema,
});

export const ServiceBranchPricingSchema = z.object({
  branchId: z.number(),
  branchNameAr: z.string(),
  branchNameEn: z.string(),
  /** Which booking types the branch currently offers (highlights the prices in use). */
  branchAllowsRegular: z.boolean(),
  branchAllowsVip: z.boolean(),
  branchAllowsHome: z.boolean(),
  isPriced: z.boolean(),
  durationMinutes: z.nullable(z.number()),
  regularPrice: z.nullable(z.number()),
  vipPrice: z.nullable(z.number()),
  isHomeAvailable: z.boolean(),
  homePrice: z.nullable(z.number()),
  isActive: z.boolean(),
});

export const ServiceDetailsSchema = z.object({
  id: z.number(),
  nameAr: z.string(),
  nameEn: z.string(),
  createdAt: z.string(),
  updatedAt: z.nullable(z.string()),
  branches: z.array(ServiceBranchPricingSchema),
});
