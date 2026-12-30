import { FormControl } from "@angular/forms";
import { describe, expect, it } from "vitest";

import { percentageValidator } from "./service-adjust.validators";
import { durationValidator, priceValidator } from "./service-form.validators";
import { westernNumber } from "./service-number.util";

describe("numbers typed with Arabic digits", () => {
  it("reads them as numbers", () => {
    expect(westernNumber(" ١٥٠٫٥ ")).toBe("150.5");
  });

  it("are valid durations, prices and percentages", () => {
    expect(durationValidator()(new FormControl("٣٠"))).toBeNull();
    expect(priceValidator()(new FormControl("١٥٠"))).toBeNull();
    expect(percentageValidator(new FormControl("-١٥"))).toBeNull();
  });
});
