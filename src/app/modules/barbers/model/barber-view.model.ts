import { BranchListItem } from "../../branches/model/branch.model";
import { BarbersQuery } from "./barber.model";

// ============================================================
// Types
// ============================================================

export type ScheduleBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;

// ============================================================
// Constants
// ============================================================

/** Filters the list screen can change (everything in the query except paging). */
export type BarberFilters = Partial<Pick<BarbersQuery, "search" | "branchId" | "isActive">>;

/** Why a photo was refused client-side (the backend answers `400 Invalid image` otherwise). */
export type BarberImageError = "type" | "size";
