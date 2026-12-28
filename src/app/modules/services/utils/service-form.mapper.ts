import { FormBuilder, FormGroup } from "@angular/forms";

import {
  SERVICE_DURATION_MIN,
  ServiceBranchPayload,
  ServiceBranchPricing,
  ServiceDetails,
  ServicePayload,
} from "../model/service.model";
import { branchesArray, createBranchPricingGroup } from "./service-form.factory";
import { ServiceFormValue } from "../model/service-view.model";
import { westernNumber } from "./service-number.util";

const text = (value: number | null): string => (value === null ? "" : String(value));

/** Smallest technically-valid price — only ever used as the placeholder below. */
const PLACEHOLDER_PRICE = 1;

/**
 * A branch you left Inactive and never priced has no real number to send — but the API always
 * wants one (see `ServiceBranchPayload`). `value` is a disabled control's raw value, so it can be
 * `""`. This never shows in the form: it is a number invented only for the outgoing request.
 */
function numberOrPlaceholder(value: string, placeholder: number): number {
  const typed = westernNumber(value);
  const n = Number(typed);
  return Number.isFinite(n) && typed !== "" ? n : placeholder;
}

/**
 * Fill the form from the branches the page shows. A branch with no price yet (`isPriced`
 * false — and every branch of a NEW service) starts blank but active, so the user only has to
 * type the numbers.
 */
export function applyBranchesToForm(
  fb: FormBuilder,
  form: FormGroup,
  branches: ServiceBranchPricing[],
): void {
  const array = branchesArray(form);
  array.clear();

  for (const branch of branches) {
    const group = createBranchPricingGroup(fb, branch.branchId);
    if (branch.isPriced) {
      group.patchValue({
        durationMinutes: text(branch.durationMinutes),
        regularPrice: text(branch.regularPrice),
        vipPrice: text(branch.vipPrice),
        isHomeAvailable: branch.isHomeAvailable,
        homePrice: text(branch.homePrice),
        isActive: branch.isActive,
      });
    }
    array.push(group);
  }
}

/** Edit mode: names + every branch's current prices. */
export function applyServiceToForm(
  fb: FormBuilder,
  form: FormGroup,
  service: ServiceDetails,
): void {
  form.patchValue({ nameAr: service.nameAr, nameEn: service.nameEn });
  applyBranchesToForm(fb, form, service.branches);
}

/**
 * Form → POST / PUT body. Names are trimmed; `homePrice` is `null` unless the branch is
 * available at home (the contract rejects a home price otherwise).
 */
export function buildServicePayload(value: ServiceFormValue): ServicePayload {
  return {
    nameAr: value.nameAr.trim(),
    nameEn: value.nameEn.trim(),
    branches: value.branches.map((b): ServiceBranchPayload => ({
      branchId: b.branchId,
      durationMinutes: numberOrPlaceholder(b.durationMinutes, SERVICE_DURATION_MIN),
      regularPrice: numberOrPlaceholder(b.regularPrice, PLACEHOLDER_PRICE),
      vipPrice: numberOrPlaceholder(b.vipPrice, PLACEHOLDER_PRICE),
      isHomeAvailable: b.isHomeAvailable,
      homePrice: b.isHomeAvailable ? numberOrPlaceholder(b.homePrice, PLACEHOLDER_PRICE) : null,
      isActive: b.isActive,
    })),
  };
}
