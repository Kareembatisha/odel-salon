import { BARBER_IMAGE_MAX_BYTES, BARBER_IMAGE_TYPES } from "../model/barber.model";
import { BarberImageError } from "../model/barber-view.model";

/**
 * Checks a chosen photo against the contract: JPG / PNG / WEBP, up to 5 MB.
 * Returns `null` when it is fine. Dimensions are only recommended (600×600+), not enforced.
 */
export function validateBarberImage(file: File): BarberImageError | null {
  if (!BARBER_IMAGE_TYPES.includes(file.type)) return "type";
  if (file.size > BARBER_IMAGE_MAX_BYTES) return "size";
  return null;
}

// Generic helpers (shared with Offers) — re-exported so existing imports keep working.
export { createPreviewUrl, revokePreviewUrl } from "@shared/utils/image-preview.util";
