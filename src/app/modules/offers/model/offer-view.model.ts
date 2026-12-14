import { ServiceBranchPayload } from "@modules/services/model/service.model";
import { CreateOfferPayload, OffersQuery } from "./offer.model";
import { BranchListItem } from "@modules/branches/model/branch.model";

/** One price line: the offer price, the services' total apart (struck through) and the saving. */
export interface PriceLine {
  key: "REGULAR" | "VIP" | "HOME";
  /** Formatted offer price, or `null` for "In branch only" (home). */
  price: string | null;
  /** Formatted "before discount" total — only when the offer is actually cheaper. */
  original: string | null;
}

export type PriceField = "regularPrice" | "vipPrice" | "homePrice";

/** A rule that failed: the API field (shown in the toast) and the i18n key of the message. */
export interface Problem {
  field: string;
  key: string;
}

export type PriceRow = ServiceBranchPayload | undefined;

/** The fields create and edit share (everything but the branch and the banner flags). */
export type OfferFields = Omit<CreateOfferPayload, "branchId">;

// ============================================================
// Constants
// ============================================================

/** A branch as the selector and the form need it. */
export type OfferBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;

export type ListQuery = Omit<OffersQuery, "branchId" | "statuses">;

/** Why a banner was refused client-side (the backend answers `400 Invalid image` otherwise). */
export type OfferImageError = "type" | "size";

/** What decides an offer's status. */
export interface OfferStatusInput {
  startDate: string;
  endDate: string | null;
  maxBookings: number | null;
  bookingsCount: number;
  stoppedAt: string | null;
}

/** The list tabs. "Ended or full" groups Ended, LimitReached and Stopped. */
export type OfferTab = "all" | "active" | "scheduled" | "endedOrFull";
