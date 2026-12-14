export function persistedUser(): { id?: number; fullName?: string; email?: string } {
  try {
    return JSON.parse(localStorage.getItem("odl_user") ?? "{}");
  } catch {
    return {};
  }
}
