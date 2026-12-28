/** The branch picked last, shared by the pages that show one branch at a time. */
const LAST_BRANCH_KEY = "odl.lastBranchId";

export function readLastBranch(): number | null {
  if (typeof localStorage === "undefined") return null;
  const id = Number(localStorage.getItem(LAST_BRANCH_KEY));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function writeLastBranch(id: number): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(LAST_BRANCH_KEY, String(id));
}

/** With nothing picked yet: the oldest branch customers can see, else the oldest. */
export function defaultBranch<T extends { id: number; isVisible?: boolean }>(
  list: readonly T[],
): T | undefined {
  const oldestFirst = [...list].sort((a, b) => a.id - b.id);
  return oldestFirst.find((b) => b.isVisible !== false) ?? oldestFirst[0];
}
