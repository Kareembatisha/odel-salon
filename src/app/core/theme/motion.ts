/**
 * Motion helpers for the few animations that run in JavaScript (counters etc.).
 * CSS animations need none of this: styles.scss already neutralises them under
 * `prefers-reduced-motion`.
 */

/** True when the user asked the OS / browser for reduced motion. SSR / test safe. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Runtime values of the motion tokens, in milliseconds (keep in sync with _motion.scss). */
export const MOTION = {
  instant: 80,
  fast: 120,
  base: 200,
  slow: 320,
  reveal: 480,
  staggerStep: 30,
  staggerMax: 7,
} as const;
