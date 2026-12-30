import { toWesternDigits } from "@shared/utils/digits.util";

/** A typed number in the form `Number()` reads: Arabic digits and the Arabic decimal mark included. */
export function westernNumber(value: unknown): string {
  return toWesternDigits(String(value ?? "")).replace("\u066b", ".").trim();
}
