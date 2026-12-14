import { ServiceOption, ServicesQuery } from "./service.model";
import { BranchListItem } from "@modules/branches/model/branch.model";

/** One line of the preview: the three prices before → after (`null` = not offered). */
export interface PreviewPrice {
  from: string;
  to: string;
}

export interface PreviewRow {
  id: number;
  name: string;
  regular: PreviewPrice;
  vip: PreviewPrice;
  home: PreviewPrice | null;
}

/** A service the bundle already has but that is no longer active in the branch. */
export type UnavailableService = Pick<ServiceOption, "id" | "nameAr" | "nameEn">;

export interface PickerItem {
  id: number;
  name: string;
  meta: string;
  unavailable: boolean;
}

/** The boxes of the "All branches" quick-fill row. */
export type FillField = "duration" | "regular" | "vip" | "home";

/** The three bulk tools of the header / selection bar. */
export type BulkTool = "adjust" | "copy" | "status";

/** A validation problem: the field label key (`VALIDATION_FIELDS.*`) and the i18n message key. */
export interface Problem {
  field: string;
  key: string;
}

/** A branch as the selector and the price grid need it. */
export type ServiceBranchOption = Pick<BranchListItem, "id" | "nameAr" | "nameEn">;

/** Filters the list screen can change (everything in the query except branch and paging). */
export type ServiceFilters = Partial<
  Pick<ServicesQuery, "search" | "isActive" | "isHomeAvailable">
>;

export type ListQuery = Omit<ServicesQuery, "branchId">;

/** Raw value of one branch group (numbers as text). */
export interface BranchPricingFormValue {
  branchId: number;
  durationMinutes: string;
  regularPrice: string;
  vipPrice: string;
  isHomeAvailable: boolean;
  homePrice: string;
  isActive: boolean;
}

export interface ServiceFormValue {
  nameAr: string;
  nameEn: string;
  branches: BranchPricingFormValue[];
}

/** What the selected services cost on their own, per booking type ("Before discount"). */
export interface ServicesTotals {
  regular: number;
  vip: number;
  /** null when nothing is selected or any service isn't available for home visits. */
  home: number | null;
  durationMinutes: number;
}
