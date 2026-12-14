/** "+1.1" / "−0.4" — a point change with its sign, the minus a real minus. */
export function signedValue(value: number, lang: string): string {
  const abs = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${abs}`;
}
