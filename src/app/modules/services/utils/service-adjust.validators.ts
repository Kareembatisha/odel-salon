import { AbstractControl, ValidationErrors } from "@angular/forms";
import { westernNumber } from "./service-number.util";
import { isValidPercentage } from "./service-price.util";

export function percentageValidator(control: AbstractControl): ValidationErrors | null {
  const text = westernNumber(control.value);
  if (text === "") return { required: true };
  return isValidPercentage(Number(text)) ? null : { percentage: true };
}
