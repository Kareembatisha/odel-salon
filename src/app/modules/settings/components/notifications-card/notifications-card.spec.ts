import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { mountCard } from "../settings-card.testing";
import { SettingsNotificationsCard } from "./notifications-card";

describe("SettingsNotificationsCard", () => {
  it("offers the four reminder times, with the saved one picked", async () => {
    const c = await mountCard(SettingsNotificationsCard);

    expect(c.all("[role=radio]").map((r) => r.textContent?.trim())).toEqual([
      "1 hour before",
      "2 hours before",
      "1 day before",
      "1 day and 2 hours before",
    ]);
    expect(c.segment("2 hours before")?.getAttribute("aria-checked")).toBe("true");
  });

  it("writes the picked reminder into the draft, as minutes", async () => {
    const c = await mountCard(SettingsNotificationsCard);

    c.segment("1 day and 2 hours before")!.click();
    await c.settle();
    expect(c.service.draft()!.reminderMinutesBefore).toBe(1560);

    c.segment("1 hour before")!.click();
    await c.settle();
    expect(c.service.draft()!.reminderMinutesBefore).toBe(60);
    expect(c.service.dirty()).toBe(true);
  });

  it("shows the review request delay, points to the Reviews page, and writes what is typed", async () => {
    const c = await mountCard(SettingsNotificationsCard);

    expect(c.input("Review request after session ends")?.value).toBe("30");
    expect(c.all(".fli__suffix")[0].textContent).toBe("min");
    expect(c.messageOf("Review request after session ends")).toBe(
      "Review display settings are on the Reviews page.",
    );

    await c.type(c.input("Review request after session ends")!, "60");
    expect(c.service.draft()!.reviewRequestDelayMinutes).toBe(60);
  });

  it("explains the limit after Save: 0–1440 minutes", async () => {
    const c = await mountCard(SettingsNotificationsCard);

    await c.type(c.input("Review request after session ends")!, "2000");
    c.service.save().subscribe();
    await c.settle();

    expect(c.messageOf("Review request after session ends")).toBe(
      "Enter a whole number from 0 to 1440",
    );
  });

  it("says offer notifications are sent by hand", async () => {
    const c = await mountCard(SettingsNotificationsCard);

    expect(c.q(".note")?.textContent).toContain("Offer notifications are sent by hand");
  });

  it("is read-only without Setting.Edit", async () => {
    const c = await mountCard(SettingsNotificationsCard, { granted: [PERMISSIONS.Setting.View] });

    expect(c.all("[role=radio]").every((r) => r.getAttribute("aria-disabled") === "true")).toBe(
      true,
    );
    expect((c.input("Review request after session ends") as HTMLInputElement).disabled).toBe(true);
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsNotificationsCard, { lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("الإشعارات");
    expect(c.segment("قبل ساعتين")?.getAttribute("aria-checked")).toBe("true");
  });
});
