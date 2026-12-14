import { ALL_PERMISSIONS, Permission } from "@core/auth/permissions";
import { MOCK_MANAGER_PERMISSIONS, MOCK_RECEPTIONIST_PERMISSIONS } from "@core/mock/mock-db";

/**
 * Two demo identities so permission-driven UI (sidebar filtering, route
 * guards, no-access page) can be exercised without a backend:
 *   admin@odel.com    → SuperAdmin   (everything)
 *   manager@odel.com  → BranchManager (operations only: no catalog edits,
 *                        reports export, settings, users or roles)
 *   receptionist@odel.com → Receptionist (can look at bookings, cannot review payments
 *                        or end sessions — a view-only user)
 * Any email starting with "manager" / "receptionist" gets that session. Password: 6+ chars.
 */
export const MANAGER_PERMISSIONS: Permission[] = MOCK_MANAGER_PERMISSIONS as Permission[];

export const RECEPTIONIST_PERMISSIONS: Permission[] = MOCK_RECEPTIONIST_PERMISSIONS as Permission[];

/** After a page reload the module state above resets — recover the email from the persisted session. */
export function persistedEmail(fallback: string): string {
  try {
    const raw = localStorage.getItem("odl_user");
    return raw ? ((JSON.parse(raw) as { email?: string }).email ?? fallback) : fallback;
  } catch {
    return fallback;
  }
}

export function sessionFor(email: string): { role: string; permissions: string[] } {
  const name = email.toLowerCase();
  if (name.startsWith("manager"))
    return { role: "BranchManager", permissions: MANAGER_PERMISSIONS };
  if (name.startsWith("receptionist")) {
    return { role: "Receptionist", permissions: RECEPTIONIST_PERMISSIONS };
  }
  return { role: "SuperAdmin", permissions: ALL_PERMISSIONS };
}

/** Name shown for each demo identity. */
export function displayName(email: string): string {
  const name = email.toLowerCase();
  if (name.startsWith("manager")) return "Layla Hassan";
  if (name.startsWith("receptionist")) return "Nour Elsayed";
  return "Omar Khaled";
}

/** Simulated network latency so loading/skeleton states are visible during dev. */
export const MOCK_DELAY_MS = 600;
