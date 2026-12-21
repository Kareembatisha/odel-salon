import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { mountCard } from "../settings-card.testing";
import { SettingsBookingCard } from "./booking-card";

describe("SettingsBookingCard", () => {
  it("shows the saved values in their boxes, with the unit", async () => {
    const c = await mountCard(SettingsBookingCard);

    expect(c.q("h2")?.textContent?.trim()).toBe("Booking");
    expect(c.input("Minimum notice")?.value).toBe("30");
    expect(c.input("Time slots every")?.value).toBe("30");
    expect(c.input("Buffer after each session")?.value).toBe("0");
    expect(c.all(".fli__suffix").map((s) => s.textContent)).toEqual(["min", "min", "min"]);
  });

  it("offers 1 day, and shows 7 / 14 / 30 days disabled as coming soon", async () => {
    const c = await mountCard(SettingsBookingCard);

    expect(c.all("[role=radio]").map((r) => r.textContent?.trim())).toEqual([
      "1 day",
      "7 days",
      "14 days",
      "30 days",
    ]);
    expect(c.segment("1 day")?.getAttribute("aria-checked")).toBe("true");
    for (const label of ["7 days", "14 days", "30 days"]) {
      expect(c.segment(label)?.getAttribute("aria-disabled")).toBe("true");
      expect(c.segment(label)?.getAttribute("title")).toBe("Coming soon");
    }

    c.segment("7 days")!.click();
    expect(c.service.draft()!.bookingWindowDays).toBe(1);
  });

  it("tells the floor of the minimum notice: the customer cancellation time", async () => {
    const c = await mountCard(SettingsBookingCard);

    expect(c.messageOf("Minimum notice")).toBe(
      "Bookings can’t be made closer to the time than this. At least 30 min.",
    );
  });

  it("previews the times customers will see, and follows the slot length", async () => {
    const c = await mountCard(SettingsBookingCard);
    expect(c.messageOf("Time slots every")).toBe("Shown times: 7:00, 7:30, 8:00…");

    await c.type(c.input("Time slots every")!, "45");

    expect(c.messageOf("Time slots every")).toBe("Shown times: 7:00, 7:45, 8:30…");
  });

  it("writes the preview times in Arabic digits", async () => {
    const c = await mountCard(SettingsBookingCard, { lang: "ar" });

    expect(c.el.textContent).toContain("٧:٠٠، ٧:٣٠، ٨:٠٠");
  });

  it("writes what is typed into the draft", async () => {
    const c = await mountCard(SettingsBookingCard);

    await c.type(c.input("Minimum notice")!, "90");
    await c.type(c.input("Buffer after each session")!, "15");

    expect(c.service.draft()).toMatchObject({ minimumNoticeMinutes: 90, bufferMinutes: 15 });
    expect(c.service.dirty()).toBe(true);
  });

  it("explains the notice problem under the box once Save was tried", async () => {
    const c = await mountCard(SettingsBookingCard);
    await c.type(c.input("Minimum notice")!, "10");
    expect(c.el.querySelector(".fli--error")).toBeNull(); // quiet until the first Save

    c.service.save().subscribe();
    await c.settle();

    expect(c.messageOf("Minimum notice")).toBe(
      "Can’t be shorter than the customer cancellation time (30 min)",
    );
  });

  it("points to the branch page for booking types and transport fees", async () => {
    const c = await mountCard(SettingsBookingCard);

    expect(c.el.textContent).toContain(
      "Booking types (Regular / VIP / Home) and transport fees are set per branch",
    );
  });

  it("is read-only without Setting.Edit", async () => {
    const c = await mountCard(SettingsBookingCard, { granted: [PERMISSIONS.Setting.View] });

    expect(c.all("input").every((i) => (i as HTMLInputElement).disabled)).toBe(true);
    expect(c.all("[role=radio]").every((r) => r.getAttribute("aria-disabled") === "true")).toBe(
      true,
    );
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsBookingCard, { lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("الحجز");
    expect(c.segment("يوم واحد")).toBeDefined();
    expect(c.input("الحد الأدنى للإشعار")).toBeDefined();
    expect(c.all(".fli__suffix")[0].textContent).toBe("د");
  });
});
