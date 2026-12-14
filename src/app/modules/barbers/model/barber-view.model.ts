import { BranchListItem } from "../../branches/model/branch.model";
import { BarbersQuery } from "./barber.model";

/** The tabs over the sheet — a client-side filter, the sheet is one small page. */
export type AttendanceFilter = "all" | "present" | "absent";

// ============================================================
// Types
// ============================================================

export type AttendanceBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;

// ============================================================
// Constants
// ============================================================

/** Filters the list screen can change (everything in the query except paging). */
export type BarberFilters = Partial<Pick<BarbersQuery, "search" | "branchId" | "isActive">>;

/** Why a photo was refused client-side (the backend answers `400 Invalid image` otherwise). */
export type BarberImageError = "type" | "size";
