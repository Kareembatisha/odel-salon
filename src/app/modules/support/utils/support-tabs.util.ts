import { PaginationMeta } from "@shared/model/api_response.model";
import { SupportMessageStatus, SupportMessagesSummary } from "../model/support.model";

/** The inbox tabs, in order. */
export type SupportTabKey = "all" | "new" | "handled";

export const SUPPORT_TABS: readonly SupportTabKey[] = ["all", "new", "handled"];

/** The `status` query of a tab (`undefined` = every message). */
export function supportTabStatus(tab: SupportTabKey): SupportMessageStatus | undefined {
  if (tab === "new") return SupportMessageStatus.New;
  if (tab === "handled") return SupportMessageStatus.Handled;
  return undefined;
}

/** Reads `newCount` / `handledCount` from `meta.additionalData`; anything missing becomes 0. */
export function readSupportSummary(
  meta: PaginationMeta | null | undefined,
): SupportMessagesSummary {
  const data = meta?.additionalData;
  const count = (key: keyof SupportMessagesSummary): number => {
    const value = data?.[key];
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
  };
  return { newCount: count("newCount"), handledCount: count("handledCount") };
}
