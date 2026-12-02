import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { settingsFixture } from "../../utils/settings.fixture";
import { mountCard } from "../settings-card.testing";
import { SettingsCustomersCard } from "./customers-card";

describe("SettingsCustomersCard", () => {
  it("shows the alert switch, what the tag does, and the number of missed bookings", async () => {
    const c = await mountCard(SettingsCustomersCard);

    expect(c.q(".toggle__title")?.textContent).toBe("Repeated no-show alert");
    expect(c.q(".toggle__hint")?.textContent).toContain("Blocking is manual only");
    expect(c.q("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
    expect(c.input("Show alert after")?.value).toBe("3");
    expect(c.q(".fli__suffix")?.textContent).toBe("missed bookings");
  });

  it("locks the number while the alert is off, and the switch brings it back", async () => {
    const c = await mountCard(SettingsCustomersCard, {
      data: settingsFixture({ noShowAlertEnabled: false }),
    });
    expect((c.input("Show alert after") as HTMLInputElement).disabled).toBe(true);
    expect(c.input("Show alert after")?.value).toBe("3");

    c.q("[role=switch]")!.click();
    await c.settle();

    expect(c.service.draft()!.noShowAlertEnabled).toBe(true);
    expect((c.input("Show alert after") as HTMLInputElement).disabled).toBe(false);
  });

  it("writes the number into the draft", async () => {
    const c = await mountCard(SettingsCustomersCard);

    await c.type(c.input("Show alert after")!, "5");

    expect(c.service.draft()!.noShowAlertThreshold).toBe(5);
    expect(c.service.dirty()).toBe(true);
  });

  it("explains the limit after Save: 1–100", async () => {
    const c = await mountCard(SettingsCustomersCard);

    await c.type(c.input("Show alert after")!, "0");
    c.service.save().subscribe();
    await c.settle();

    expect(c.messageOf("Show alert after")).toBe("Enter a whole number from 1 to 100");
  });

  it("is read-only without Setting.Edit", async () => {
    const c = await mountCard(SettingsCustomersCard, { granted: [PERMISSIONS.Setting.View] });

    expect(c.q("[role=switch]")?.hasAttribute("disabled")).toBe(true);
    expect((c.input("Show alert after") as HTMLInputElement).disabled).toBe(true);
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsCustomersCard, { lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("العملاء");
    expect(c.q(".fli__suffix")?.textContent).toBe("حجز فائت");
  });
});
