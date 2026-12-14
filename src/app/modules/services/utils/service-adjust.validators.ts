import { AbstractControl, ValidationErrors } from "@angular/forms";
import { isValidPercentage } from "./service-price.util";

export function percentageValidator(control: AbstractControl): ValidationErrors | null {
  const text = String(control.value ?? "").trim();
  if (text === "") return { required: true };
  return isValidPercentage(Number(text)) ? null : { percentage: true };
}
