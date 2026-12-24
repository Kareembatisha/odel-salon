import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { NAV_SECTIONS } from "../../layout/main-layout/nav.config";
import { MAIN_ROUTES } from "../main.routes";
import { BarbersSchedule } from "./pages/barbers-schedule/barbers-schedule";
import { BarbersList } from "./pages/barbers-list/barbers-list";

describe("Barbers wiring", () => {
  it("routes /main/barbers behind the Barber.View permission guard, with a breadcrumb", () => {
    const route = MAIN_ROUTES.find((r) => r.path === "barbers");

    expect(route).toBeDefined();
    expect(route!.canActivate).toHaveLength(1);
    expect(route!.data).toEqual({
      permission: PERMISSIONS.Barber.View,
      breadcrumb: "LAYOUT.NAV.BARBERS",
    });
    expect(route!.loadComponent).toBeTypeOf("function");
  });

  it("lazy-loads the barbers list page", async () => {
    const route = MAIN_ROUTES.find((r) => r.path === "barbers")!;
    const component = await (route.loadComponent as () => Promise<unknown>)();
    expect(component).toBe(BarbersList);
  });

  it("adds a sidebar item in the Salon section, guarded by the same permission as the route", () => {
    const salon = NAV_SECTIONS.find((s) => s.id === "salon")!;
    const item = salon.items.find((i) => i.id === "barbers");

    expect(item).toMatchObject({
      labelKey: "LAYOUT.NAV.BARBERS",
      route: "/main/barbers",
      permission: PERMISSIONS.Barber.View,
    });
    expect(item!.icon).toMatch(/^pi pi-/);
  });

  it("sits after Branches and Chairs in the sidebar, with Today's hours right under it (Services, Packages and Offers come last)", () => {
    const ids = NAV_SECTIONS.find((s) => s.id === "salon")!.items.map((i) => i.id);
    expect(ids).toEqual([
      "branches",
      "chairs",
      "barbers",
      "barber-schedule",
      "services",
      "packages",
      "offers",
      "coupons",
    ]);
  });

  it("routes /main/barbers/schedule behind the Barber.Schedule permission only", () => {
    const route = MAIN_ROUTES.find((r) => r.path === "barbers/schedule");

    expect(route).toBeDefined();
    expect(route!.canActivate).toHaveLength(1);
    expect(route!.data).toEqual({
      permission: PERMISSIONS.Barber.Schedule,
      breadcrumb: ["LAYOUT.NAV.BARBERS", "BARBERS.SCHEDULE.BREADCRUMB"],
    });
  });

  it("lazy-loads the schedule page", async () => {
    const route = MAIN_ROUTES.find((r) => r.path === "barbers/schedule")!;
    const component = await (route.loadComponent as () => Promise<unknown>)();
    expect(component).toBe(BarbersSchedule);
  });

  it("adds a Today's hours sidebar item gated by Barber.Schedule (not Barber.View)", () => {
    const salon = NAV_SECTIONS.find((s) => s.id === "salon")!;
    const item = salon.items.find((i) => i.id === "barber-schedule");

    expect(item).toMatchObject({
      labelKey: "LAYOUT.NAV.BARBER_SCHEDULE",
      route: "/main/barbers/schedule",
      permission: PERMISSIONS.Barber.Schedule,
    });
    expect(item!.icon).toMatch(/^pi pi-/);
  });
});
