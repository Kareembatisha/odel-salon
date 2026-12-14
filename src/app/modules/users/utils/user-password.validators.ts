import { AbstractControl, ValidationErrors } from "@angular/forms";

export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const a = group.get("password")?.value ?? "";
  const b = group.get("passwordConfirmation")?.value ?? "";
  return b && a !== b ? { mismatch: true } : null;
}
