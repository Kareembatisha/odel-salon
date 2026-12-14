import { ChairType } from "../model/chair.model";

// ============================================================
// Mock Repository
// ============================================================

/**
 * In-memory implementation of {@link IChairRepository}.
 *
 * Reads from and writes to the shared {@link MockDb}, and keeps each branch's
 * `regularChairsCount` / `vipChairsCount` totals in sync so the Branches screen
 * stays consistent. It enforces the same business rules as the backend:
 * unique name per branch, and the "last active chair of an offered type in a
 * visible branch" lock (409) on deactivate / delete / change type.
 */
/** The API's ChairTypeEnum only has Regular (0) and Vip (1). */
export const isChairType = (value: unknown): value is ChairType =>
  value === ChairType.Regular || value === ChairType.Vip;
