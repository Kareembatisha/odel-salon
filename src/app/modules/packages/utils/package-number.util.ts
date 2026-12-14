/** Number typed into a text field → `NaN` when empty or not a number (never 0 for ""). */
export function toNumber(value: unknown): number {
  const text = String(value ?? "").trim();
  return text === "" ? NaN : Number(text);
}
