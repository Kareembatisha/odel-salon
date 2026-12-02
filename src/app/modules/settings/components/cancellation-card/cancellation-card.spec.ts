import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { mountCard } from "../settings-card.testing";
import { SettingsCancellationCard } from "./cancellation-card";

describe("SettingsCancellationCard", () => {
  it("shows the two rules the customer meets", async () => {
    const c = await mountCard(SettingsCancellationCard);

    expect(c.q(".rule--before")?.textContent).toContain("Before the booking time");
    expect(c.q(".rule--before")?.textContent).toContain("Customer or branch cancels → full refund");
    expect(c.q(".rule--after")?.textContent).toContain("After the booking time");
    expect(c.q(".rule--after")?.textContent).toContain(
      "Only the branch cancels → fee, the rest refunded",
    );
  });

  it("shows the penalty percent with a worked example", async () => {
    const c = await mountCard(SettingsCancellationCard);

    expect(c.input("Penalty after booking time")?.value).toBe("20");
    expect(c.all(".fli__suffix")[0].textContent).toBe("%");
    expect(c.messageOf("Penalty after booking time")).toBe(
      "Example: EGP 340 booking → EGP 68 fee, EGP 272 refunded.",
    );
  });

  it("recalculates the example as the percent is typed", async () => {
    const c = await mountCard(SettingsCancellationCard);

    await c.type(c.input("Penalty after booking time")!, "50");

    expect(c.service.draft()!.noShowFeePercent).toBe(50);
    expect(c.messageOf("Penalty after booking time")).toBe(
      "Example: EGP 340 booking → EGP 170 fee, EGP 170 refunded.",
    );
  });

  it("drops the example while the percent is empty or out of range, and says why after Save", async () => {
    const c = await mountCard(SettingsCancellationCard);

    await c.type(c.input("Penalty after booking time")!, "150");
    expect(c.messageOf("Penalty after booking time")).toBeUndefined();

    c.service.save().subscribe();
    await c.settle();
    expect(c.messageOf("Penalty after booking time")).toBe("Enter a whole number from 0 to 100");
  });

  it("explains how refunds are made", async () => {
    const c = await mountCard(SettingsCancellationCard);

    expect(c.q(".note")?.textContent).toContain("Refund sent");
  });

  it("is read-only without Setting.Edit", async () => {
    const c = await mountCard(SettingsCancellationCard, { granted: [PERMISSIONS.Setting.View] });

    expect((c.input("Penalty after booking time") as HTMLInputElement).disabled).toBe(true);
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsCancellationCard, { lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("الإلغاء والغرامة");
    expect(c.messageOf("الغرامة بعد موعد الحجز")).toContain("غرامة 68 ج.م");
  });
});
