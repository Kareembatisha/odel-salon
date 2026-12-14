import { ChairsQuery } from "./chair.model";

// ============================================================
// Constants
// ============================================================

/** Filters the list screen can change (everything in the query except paging). */
export type ChairFilters = Partial<Pick<ChairsQuery, "search" | "branchId" | "type" | "isActive">>;
