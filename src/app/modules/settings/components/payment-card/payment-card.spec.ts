import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { settingsFixture } from "../../utils/settings.fixture";
import { mountCard } from "../settings-card.testing";
import { SettingsPaymentCard } from "./payment-card";

const switches = (c: Awaited<ReturnType<typeof mountCard>>) =>
  c.all("[role=switch]") as HTMLButtonElement[];

describe("SettingsPaymentCard", () => {
  it("shows InstaPay, mobile wallets and card, each with what it means", async () => {
    const c = await mountCard(SettingsPaymentCard);

    expect(c.all(".toggle__title").map((t) => t.textContent)).toEqual([
      "InstaPay",
      "Mobile wallets",
      "Card (Visa / Mastercard / Meeza)",
    ]);
    expect(c.all(".toggle__hint")[0].textContent).toContain("InstaPay address");
    expect(c.all(".toggle__hint")[1].textContent).toBe(
      "Vodafone Cash · Orange Cash · Etisalat Cash",
    );
    expect(c.all(".toggle__hint")[2].textContent).toContain("Paymob");
    expect(switches(c).map((s) => s.getAttribute("aria-checked"))).toEqual([
      "true",
      "true",
      "true",
    ]);
  });

  it("shows the not-configured hint when Paymob isn't set up on the server", async () => {
    const c = await mountCard(SettingsPaymentCard, {
      data: settingsFixture({ cardGatewayConfigured: false }),
    });

    expect(c.all(".toggle__hint")[2].textContent).toBe("Paymob isn’t set up on the server yet");
  });

  it("shows the review time with its explanation, and writes what is typed", async () => {
    const c = await mountCard(SettingsPaymentCard);

    expect(c.input("Payment review time")?.value).toBe("30");
    expect(c.messageOf("Payment review time")).toBe(
      "After this the payment shows as “late”. Nothing is cancelled automatically. Card payments never enter review.",
    );

    await c.type(c.input("Payment review time")!, "45");
    expect(c.service.draft()!.paymentReviewMinutes).toBe(45);
  });

  it("lets one method be switched off while the other stays on", async () => {
    const c = await mountCard(SettingsPaymentCard);

    switches(c)[0].click();
    await c.settle();

    expect(c.service.draft()).toMatchObject({ instaPayEnabled: false, walletsEnabled: true });
    expect(c.q(".problem")).toBeNull();
  });

  it("warns at once when every method is off, and the warning goes when one is back on", async () => {
    const c = await mountCard(SettingsPaymentCard);

    switches(c)[0].click();
    await c.settle();
    switches(c)[1].click();
    await c.settle();
    switches(c)[2].click();
    await c.settle();
    expect(c.q(".problem")?.textContent?.trim()).toBe("Keep at least one payment method on");

    switches(c)[1].click();
    await c.settle();
    expect(c.q(".problem")).toBeNull();
  });

  it("does not send every method off: Save stops and the warning stays", async () => {
    const c = await mountCard(SettingsPaymentCard, {
      data: settingsFixture({ instaPayEnabled: false, walletsEnabled: true, cardEnabled: false }),
    });
    switches(c)[1].click();
    await c.settle();

    c.service.save().subscribe();
    await c.settle();

    expect(c.service.hasErrors()).toBe(true);
    expect(c.q(".problem")?.textContent).toContain("at least one payment method");
  });

  it("shows the server's own words for the payment problem", async () => {
    const c = await mountCard(SettingsPaymentCard);
    (
      c.service as unknown as { serverErrors: { set(v: Record<string, string>): void } }
    ).serverErrors.set({
      walletsEnabled: "At least one payment method must stay enabled",
    });
    await c.settle();

    expect(c.q(".problem")?.textContent?.trim()).toBe(
      "At least one payment method must stay enabled",
    );
  });

  it("explains the review time limit after Save: 1–1440", async () => {
    const c = await mountCard(SettingsPaymentCard);

    await c.type(c.input("Payment review time")!, "0");
    c.service.save().subscribe();
    await c.settle();

    expect(c.messageOf("Payment review time")).toBe("Enter a whole number from 1 to 1440");
  });

  it("explains how payment works", async () => {
    const c = await mountCard(SettingsPaymentCard);

    expect(c.q(".note")?.textContent).toContain("Full payment up front");
    expect(c.q(".note")?.textContent).toContain("paid in cash at the branch");
  });

  it("is read-only without Setting.Edit", async () => {
    const c = await mountCard(SettingsPaymentCard, { granted: [PERMISSIONS.Setting.View] });

    expect(switches(c).every((s) => s.hasAttribute("disabled"))).toBe(true);
    expect((c.input("Payment review time") as HTMLInputElement).disabled).toBe(true);
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsPaymentCard, { lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("الدفع");
    expect(c.all(".toggle__title").map((t) => t.textContent)).toEqual([
      "إنستا باي",
      "المحافظ الإلكترونية",
      "بطاقة (فيزا / ماستركارد / ميزة)",
    ]);
  });
});
