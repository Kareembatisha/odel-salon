import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { settingsFixture } from "../../utils/settings.fixture";
import { mountCard } from "../settings-card.testing";
import { SettingsPaymentCard } from "./payment-card";

const switches = (c: Awaited<ReturnType<typeof mountCard>>) =>
  c.all("[role=switch]") as HTMLButtonElement[];

describe("SettingsPaymentCard", () => {
  it("shows card and mobile wallet, each with what it means", async () => {
    const c = await mountCard(SettingsPaymentCard);

    expect(c.all(".toggle__title").map((t) => t.textContent)).toEqual([
      "Card (Visa / Mastercard / Meeza)",
      "Mobile wallet",
    ]);
    expect(c.all(".toggle__hint")[0].textContent).toContain("Paymob");
    expect(c.all(".toggle__hint")[1].textContent).toContain("mobile wallet");
    expect(switches(c).map((s) => s.getAttribute("aria-checked"))).toEqual(["true", "true"]);
  });

  it("lets one method be switched off while the other stays on, with no warning", async () => {
    const c = await mountCard(SettingsPaymentCard);

    switches(c)[0].click();
    await c.settle();

    expect(c.service.draft()).toMatchObject({ cardEnabled: false, walletEnabled: true });
    expect(c.q(".problem")).toBeNull();
  });

  it("warns, without blocking, when both are off: customers can only pay with points", async () => {
    const c = await mountCard(SettingsPaymentCard, {
      data: settingsFixture({ cardEnabled: true, walletEnabled: false }),
    });

    switches(c)[0].click();
    await c.settle();
    expect(c.q(".problem")?.textContent?.trim()).toBe(
      "Both are off: customers can only pay with their points.",
    );

    c.service.save().subscribe();
    await c.settle();
    expect(c.service.hasErrors()).toBe(false);

    switches(c)[1].click();
    await c.settle();
    expect(c.q(".problem")).toBeNull();
  });

  it("explains how payment works", async () => {
    const c = await mountCard(SettingsPaymentCard);

    expect(c.q(".note")?.textContent).toContain("Full payment up front");
    expect(c.q(".note")?.textContent).toContain("paid in cash at the branch");
  });

  it("is read-only without Setting.Edit", async () => {
    const c = await mountCard(SettingsPaymentCard, { granted: [PERMISSIONS.Setting.View] });

    expect(switches(c).every((s) => s.hasAttribute("disabled"))).toBe(true);
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsPaymentCard, { lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("الدفع");
    expect(c.all(".toggle__title").map((t) => t.textContent)).toEqual([
      "البطاقة (Visa / Mastercard / ميزة)",
      "المحفظة الإلكترونية",
    ]);
  });
});
