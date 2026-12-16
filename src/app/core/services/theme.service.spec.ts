import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeService } from "./theme.service";

describe("ThemeService", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    TestBed.configureTestingModule({});
  });

  it("defaults to light", () => {
    const service = TestBed.inject(ThemeService);
    expect(service.mode()).toBe("light");
    expect(service.isDark()).toBe(false);
  });

  it("toggles, persists and applies data-theme", () => {
    const service = TestBed.inject(ThemeService);
    service.toggle();
    TestBed.tick();
    expect(service.mode()).toBe("dark");
    expect(localStorage.getItem("odl_theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  describe("crossfade", () => {
    const setTransition = (fn: unknown): void => {
      Object.defineProperty(document, "startViewTransition", {
        value: fn,
        configurable: true,
        writable: true,
      });
    };

    afterEach(() => {
      Reflect.deleteProperty(document, "startViewTransition");
      document.documentElement.classList.remove("odl-theme-ready", "odl-theming");
      vi.unstubAllGlobals();
    });

    it("changes theme inside a view transition when the browser supports it", async () => {
      document.documentElement.classList.add("odl-theme-ready");
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      const start = vi.fn((update: () => void) => {
        update();
        return { finished: Promise.resolve() };
      });
      setTransition(start);

      const service = TestBed.inject(ThemeService);
      service.toggle();

      expect(start).toHaveBeenCalledTimes(1);
      expect(service.mode()).toBe("dark");
      expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
      expect(document.documentElement.classList.contains("odl-theming")).toBe(true);
      await Promise.resolve();
      await Promise.resolve();
      expect(document.documentElement.classList.contains("odl-theming")).toBe(false);
    });

    it("changes theme instantly under reduced motion", () => {
      document.documentElement.classList.add("odl-theme-ready");
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      const start = vi.fn();
      setTransition(start);

      const service = TestBed.inject(ThemeService);
      service.toggle();

      expect(start).not.toHaveBeenCalled();
      expect(service.mode()).toBe("dark");
    });
  });
});
