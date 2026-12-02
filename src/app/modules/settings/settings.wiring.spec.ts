import { describe, expect, it } from "vitest";

import { ALL_PERMISSIONS, PERMISSIONS } from "@core/auth/permissions";
import { NAV_SECTIONS } from "../../layout/main-layout/nav.config";
import { unsavedChangesGuard } from "@core/guards/unsaved-changes.guard";
import { MAIN_ROUTES } from "../main.routes";
import { SettingsPage } from "./pages/settings/settings";

describe("Settings wiring", () => {
  it("uses the contract's permission names", () => {
    expect(PERMISSIONS.Setting.View).toBe("Setting.View");
    expect(PERMISSIONS.Setting.Edit).toBe("Setting.Edit");
    expect(ALL_PERMISSIONS).toContain("Setting.Edit");
  });

  it("routes /main/settings behind the Setting.View guard, with a breadcrumb", async () => {
    const route = MAIN_ROUTES.find((r) => r.path === "settings")!;
    expect(route.canActivate).toHaveLength(1);
    expect(route.canDeactivate).toEqual([unsavedChangesGuard]); // unsaved edits are not lost by accident
    expect(route.data).toEqual({
      permission: PERMISSIONS.Setting.View,
      breadcrumb: "LAYOUT.NAV.SETTINGS",
    });
    expect(await (route.loadComponent as () => Promise<unknown>)()).toBe(SettingsPage);
  });

  it("adds a sidebar item guarded by the same permission", () => {
    const item = NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.id === "settings");
    expect(item).toMatchObject({
      labelKey: "LAYOUT.NAV.SETTINGS",
      route: "/main/settings",
      permission: PERMISSIONS.Setting.View,
    });
    expect(item!.icon).toMatch(/^pi pi-/);
  });
});
