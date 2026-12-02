import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { PointsDiscountLimit, PointsExpiry } from "../../model/settings.model";
import { settingsFixture } from "../../utils/settings.fixture";
import { mountCard } from "../settings-card.testing";
import { SettingsPointsCard } from "./points-card";

const on = (over = {}) => settingsFixture({ pointsEnabled: true, ...over });

describe("SettingsPointsCard", () => {
  it("shows the switch and the three numbers with their units", async () => {
    const c = await mountCard(SettingsPointsCard, { data: on() });

    expect(c.q("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
    expect(c.input("1 point per")?.value).toBe("10");
    expect(c.input("Value of 10 points")?.value).toBe("1");
    expect(c.input("Minimum points to use")?.value).toBe("100");
    expect(c.all(".fli__suffix").map((s) => s.textContent)).toEqual([
      "EGP paid",
      "EGP off",
      "points",
      "% of booking",
    ]);
  });

  it("locks the numbers while points are off, but keeps them visible", async () => {
    const c = await mountCard(SettingsPointsCard, {
      data: settingsFixture({ pointsEnabled: false }),
    });

    expect(c.q("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
    expect(c.all("input").every((i) => (i as HTMLInputElement).disabled)).toBe(true);
    expect(c.input("1 point per")?.value).toBe("10");
    expect(c.all("[role=radio]").every((r) => r.getAttribute("aria-disabled") === "true")).toBe(
      true,
    );
  });

  it("the switch turns points on and unlocks the fields", async () => {
    const c = await mountCard(SettingsPointsCard, {
      data: settingsFixture({ pointsEnabled: false }),
    });

    c.q("[role=switch]")!.click();
    await c.settle();

    expect(c.service.draft()!.pointsEnabled).toBe(true);
    expect((c.input("1 point per") as HTMLInputElement).disabled).toBe(false);
  });

  it("writes the three numbers into the draft", async () => {
    const c = await mountCard(SettingsPointsCard, { data: on() });

    await c.type(c.input("1 point per")!, "20");
    await c.type(c.input("Value of 10 points")!, "2");
    await c.type(c.input("Minimum points to use")!, "50");

    expect(c.service.draft()).toMatchObject({
      pointsEarnAmount: 20,
      pointsValuePerTen: 2,
      pointsMinToRedeem: 50,
    });
  });

  describe("discount limit", () => {
    it("offers No limit / % of booking / Fixed amount, with the saved one picked", async () => {
      const c = await mountCard(SettingsPointsCard, { data: on() });

      expect(c.segment("% of booking")?.getAttribute("aria-checked")).toBe("true");
      expect(c.segment("No limit")).toBeDefined();
      expect(c.segment("Fixed amount")).toBeDefined();
    });

    it("shows Max discount with a worked example for a percentage", async () => {
      const c = await mountCard(SettingsPointsCard, { data: on() });

      expect(c.input("Max discount")?.value).toBe("50");
      expect(c.messageOf("Max discount")).toBe("Example: EGP 340 booking → max EGP 170 off.");
    });

    it("hides Max discount, and sends no value, for No limit", async () => {
      const c = await mountCard(SettingsPointsCard, { data: on() });

      c.segment("No limit")!.click();
      await c.settle();

      expect(c.input("Max discount")).toBeUndefined();
      expect(c.service.draft()).toMatchObject({
        pointsDiscountLimit: PointsDiscountLimit.None,
        pointsDiscountLimitValue: null,
      });
    });

    it("starts a limit at 50 when there was none, and keeps a value that already fits", async () => {
      const c = await mountCard(SettingsPointsCard, {
        data: on({ pointsDiscountLimit: PointsDiscountLimit.None, pointsDiscountLimitValue: null }),
      });

      c.segment("Fixed amount")!.click();
      await c.settle();
      expect(c.service.draft()!.pointsDiscountLimitValue).toBe(50);
      expect(c.all(".fli__suffix").at(-1)?.textContent).toBe("EGP");

      await c.type(c.input("Max discount")!, "80");
      c.segment("% of booking")!.click();
      await c.settle();
      expect(c.service.draft()!.pointsDiscountLimitValue).toBe(80); // 80 is a fine percentage
    });

    it("does not carry an amount that isn't a percentage over to %", async () => {
      const c = await mountCard(SettingsPointsCard, {
        data: on({ pointsDiscountLimit: PointsDiscountLimit.Fixed, pointsDiscountLimitValue: 250 }),
      });
      expect(c.messageOf("Max discount")).toBe("Example: EGP 340 booking → max EGP 250 off.");

      c.segment("% of booking")!.click();
      await c.settle();

      expect(c.service.draft()!.pointsDiscountLimitValue).toBe(50);
    });

    it("says what a bad Max discount is after Save", async () => {
      const c = await mountCard(SettingsPointsCard, { data: on() });

      await c.type(c.input("Max discount")!, "0");
      c.service.save().subscribe();
      await c.settle();

      expect(c.messageOf("Max discount")).toBe("Enter a whole number from 1 to 100");
    });
  });

  it("offers when points expire, and writes the choice", async () => {
    const c = await mountCard(SettingsPointsCard, { data: on() });
    expect(c.segment("Never expire")?.getAttribute("aria-checked")).toBe("true");

    c.segment("After 12 months")!.click();
    await c.settle();

    expect(c.service.draft()!.pointsExpiry).toBe(PointsExpiry.After12Months);
  });

  describe("as customers see it", () => {
    const sentence = (c: Awaited<ReturnType<typeof mountCard>>) =>
      c.q(".customer-view")?.textContent?.replace(/\s+/g, " ").trim();

    it("reads the rules back as one sentence", async () => {
      const c = await mountCard(SettingsPointsCard, { data: on() });

      expect(sentence(c)).toBe(
        "As customers see it: “Earn 1 point per EGP 10 · 10 points = EGP 1 · use up to 50% of a booking”",
      );
    });

    it("follows the edits and the limit kind", async () => {
      const c = await mountCard(SettingsPointsCard, { data: on() });

      await c.type(c.input("1 point per")!, "5");
      c.segment("Fixed amount")!.click();
      await c.settle();
      expect(sentence(c)).toContain(
        "Earn 1 point per EGP 5 · 10 points = EGP 1 · use up to EGP 50 per booking",
      );

      c.segment("No limit")!.click();
      await c.settle();
      expect(sentence(c)).toContain("no limit on use");
    });

    it("disappears while a number it needs is missing", async () => {
      const c = await mountCard(SettingsPointsCard, { data: on() });

      await c.type(c.input("1 point per")!, "");

      expect(c.q(".customer-view")).toBeNull();
    });
  });

  it("says points are earned on completed bookings only", async () => {
    const c = await mountCard(SettingsPointsCard, { data: on() });

    expect(c.q(".note")?.textContent).toContain("Changes apply to new bookings only.");
  });

  it("is read-only without Setting.Edit", async () => {
    const c = await mountCard(SettingsPointsCard, {
      data: on(),
      granted: [PERMISSIONS.Setting.View],
    });

    expect(c.q("[role=switch]")?.hasAttribute("disabled")).toBe(true);
    expect(c.all("input").every((i) => (i as HTMLInputElement).disabled)).toBe(true);
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsPointsCard, { data: on(), lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("النقاط");
    expect(c.segment("بدون حد")).toBeDefined();
    expect(c.q(".customer-view")?.textContent).toContain("اكسب نقطة لكل 10 ج.م");
  });
});
