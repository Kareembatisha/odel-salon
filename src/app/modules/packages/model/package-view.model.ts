import { BranchListItem } from "@modules/branches/model/branch.model";
import { PackagesQuery } from "./package.model";

/** One price line of the card: what the package costs, what the services cost apart, and the saving. */
export interface PriceLine {
  key: "REGULAR" | "VIP" | "HOME";
  /** Formatted package price, or `null` for "In branch only" (home). */
  price: string | null;
  /** Formatted "before discount" total — shown struck through only when there is a saving. */
  original: string | null;
  /** Formatted saving ("EGP 20"), or `null` when the package isn't cheaper. */
  saving: string | null;
}

export type PriceField = "regularPrice" | "vipPrice" | "homePrice";

/** A rule that failed: the API field (shown in the toast) and the i18n key of the message. */
export interface Problem {
  field: string;
  key: string;
}

// ============================================================
// Constants
// ============================================================

/** A branch as the selector and the form need it. */
export type PackageBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;

/** Filters the list screen can change (everything in the query except branch and paging). */
export type PackageFilters = Partial<Pick<PackagesQuery, "search" | "isActive">>;

export type ListQuery = Omit<PackagesQuery, "branchId">;
