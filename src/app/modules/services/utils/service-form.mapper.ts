import { FormBuilder, FormGroup } from "@angular/forms";

import {
  ServiceBranchPayload,
  ServiceBranchPricing,
  ServiceDetails,
  ServicePayload,
} from "../model/service.model";
import { branchesArray, createBranchPricingGroup } from "./service-form.factory";
import { ServiceFormValue } from "../model/service-view.model";
import { westernNumber } from "./service-number.util";

const text = (value: number | null): string => (value === null ? "" : String(value));

/** The typed number, or `null` when the field is empty (a disabled control may be `""`). */
function numberOrNull(value: string): number | null {
  const typed = westernNumber(value);
  const n = Number(typed);
  return Number.isFinite(n) && typed !== "" ? n : null;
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
  // A saved service: a branch without prices is one it isn't offered in, so it starts Inactive
  // and doesn't ask for numbers on every edit.
  service.branches.forEach((branch, i) => {
    if (!branch.isPriced) branchesArray(form).at(i).patchValue({ isActive: false });
  });
}

/**
 * Form → POST / PUT body. Names are trimmed; `homePrice` is `null` unless the branch is
 * available at home (the contract rejects a home price otherwise).
 */
export function buildServicePayload(value: ServiceFormValue): ServicePayload {
  return {
    nameAr: value.nameAr.trim(),
    nameEn: value.nameEn.trim(),
    branches: value.branches.map(toBranchPayload),
  };
}

/**
 * A branch left Inactive without a full price is sent as "not priced": every number `null`.
 * It stays in the list because the API wants every branch exactly once.
 */
function toBranchPayload(b: ServiceFormValue["branches"][number]): ServiceBranchPayload {
  const durationMinutes = numberOrNull(b.durationMinutes);
  const regularPrice = numberOrNull(b.regularPrice);
  const vipPrice = numberOrNull(b.vipPrice);
  const priced = durationMinutes !== null && regularPrice !== null && vipPrice !== null;
  const homePrice = priced && b.isHomeAvailable ? numberOrNull(b.homePrice) : null;

  if (!b.isActive && !priced) {
    return {
      branchId: b.branchId,
      durationMinutes: null,
      regularPrice: null,
      vipPrice: null,
      isHomeAvailable: false,
      homePrice: null,
      isActive: false,
    };
  }
  return {
    branchId: b.branchId,
    durationMinutes,
    regularPrice,
    vipPrice,
    isHomeAvailable: b.isActive ? b.isHomeAvailable : homePrice !== null,
    homePrice,
    isActive: b.isActive,
  };
}
