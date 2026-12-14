/** Up to 2 decimals (EGP). */
export const hasAtMostTwoDecimals = (n: number): boolean =>
  Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
