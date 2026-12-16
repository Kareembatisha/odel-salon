import { afterEach, describe, expect, it, vi } from "vitest";
import { MOTION, prefersReducedMotion } from "./motion";

describe("motion helpers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reports reduced motion from matchMedia", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }));
    expect(prefersReducedMotion()).toBe(true);
  });

  it("is false when matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(prefersReducedMotion()).toBe(false);
  });

  it("keeps the total stagger under 400ms", () => {
    expect(MOTION.staggerStep * MOTION.staggerMax + MOTION.slow).toBeLessThan(600);
    expect(MOTION.staggerStep * MOTION.staggerMax).toBeLessThan(400);
  });
});
