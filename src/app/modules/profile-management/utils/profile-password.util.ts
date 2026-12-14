import { AbstractControl, ValidationErrors } from "@angular/forms";

export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const next = group.get("newPassword")?.value ?? "";
  const confirm = group.get("newPasswordConfirmation")?.value ?? "";
  return confirm && next !== confirm ? { mismatch: true } : null;
}

export function differsFromCurrent(group: AbstractControl): ValidationErrors | null {
  const current = group.get("currentPassword")?.value ?? "";
  const next = group.get("newPassword")?.value ?? "";
  return current && next && current === next ? { sameAsCurrent: true } : null;
}
