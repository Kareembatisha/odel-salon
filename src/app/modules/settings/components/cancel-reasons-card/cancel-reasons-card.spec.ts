import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@core/auth/permissions";
import { CancelReasonDraft } from "../../model/settings.model";
import { settingsFixture } from "../../utils/settings.fixture";
import { mountCard } from "../settings-card.testing";
import { SettingsCancelReasonsCard } from "./cancel-reasons-card";

type Card = Awaited<ReturnType<typeof mountCard>>;

const chips = (c: Card) => c.all(".chip__name").map((n) => n.textContent?.trim());
const names = (c: Card) => c.service.draft()!.cancelReasons.map((r) => r.nameEn);
const button = (c: Card, label: string) =>
  Array.from(c.el.querySelectorAll<HTMLButtonElement>("button")).find(
    (b) => b.textContent?.trim() === label,
  );
const manyReasons = (n: number) =>
  settingsFixture({
    cancelReasons: Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      nameAr: `سبب ${i + 1}`,
      nameEn: `Reason ${i + 1}`,
    })),
  });

describe("SettingsCancelReasonsCard", () => {
  it("lists the reasons in order, as the customer will see them", async () => {
    const c = await mountCard(SettingsCancelReasonsCard);

    expect(c.q("h2")?.textContent?.trim()).toBe("Cancel reasons");
    expect(chips(c)).toEqual([
      "Change of plans",
      "Booked by mistake",
      "Want another time",
      "Other",
    ]);
    expect(c.q(".note")?.textContent).toContain("Options the customer sees when cancelling");
  });

  it("names each chip in the language of the page, falling back to the other one", async () => {
    const ar = await mountCard(SettingsCancelReasonsCard, { lang: "ar" });
    expect(chips(ar)).toEqual(["تغيير في الخطط", "حجزت بالخطأ", "أريد وقتًا آخر", "أخرى"]);
  });

  describe("remove", () => {
    it("takes a reason out of the draft", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);

      c.all(".chip__remove")[1].click();
      await c.settle();

      expect(names(c)).toEqual(["Change of plans", "Want another time", "Other"]);
      expect(c.service.dirty()).toBe(true);
    });

    it("has a clear label for screen readers", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);

      expect(c.all(".chip__remove")[0].getAttribute("aria-label")).toBe("Remove Change of plans");
    });

    it("keeps the last reason: its remove button is off and the page says why", async () => {
      const c = await mountCard(SettingsCancelReasonsCard, { data: manyReasons(1) });

      expect(c.all(".chip__remove")[0].hasAttribute("disabled")).toBe(true);
      expect(c.q(".note:nth-of-type(2)")?.textContent ?? c.el.textContent).toContain(
        "Keep at least one reason.",
      );
    });
  });

  describe("add", () => {
    it("opens an empty editor, and Cancel closes it without a change", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);

      button(c, "Add reason")!.click();
      await c.settle();
      expect(c.q(".editor")).not.toBeNull();
      expect(c.input("Reason in English")?.value).toBe("");

      button(c, "Cancel")!.click();
      await c.settle();

      expect(c.q(".editor")).toBeNull();
      expect(c.service.dirty()).toBe(false);
    });

    it("adds the new reason at the end, with no id until the page is saved", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      button(c, "Add reason")!.click();
      await c.settle();

      await c.type(c.input("Reason in English")!, " Emergency ");
      await c.type(c.input("Reason in Arabic")!, "طارئ");
      button(c, "Done")!.click();
      await c.settle();

      expect(c.service.draft()!.cancelReasons.at(-1)).toEqual({
        id: null,
        nameAr: "طارئ",
        nameEn: "Emergency",
      });
      expect(chips(c).at(-1)).toBe("Emergency");
      expect(c.q(".editor")).toBeNull();
    });

    it("asks for both names, and does not add until they are there", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      button(c, "Add reason")!.click();
      await c.settle();
      expect(c.el.querySelector(".fli--error")).toBeNull(); // quiet until Done is tried

      button(c, "Done")!.click();
      await c.settle();

      expect(c.messageOf("Reason in English")).toBe("Required");
      expect(c.messageOf("Reason in Arabic")).toBe("Required");
      expect(names(c)).toHaveLength(4);

      await c.type(c.input("Reason in English")!, "Emergency"); // checks live from now on
      expect(c.messageOf("Reason in English")).toBeUndefined();
    });

    it("refuses a name that is too long, or already used (ignoring case)", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      button(c, "Add reason")!.click();
      await c.settle();

      await c.type(c.input("Reason in English")!, "x".repeat(51));
      await c.type(c.input("Reason in Arabic")!, "أخرى");
      button(c, "Done")!.click();
      await c.settle();
      expect(c.messageOf("Reason in English")).toBe("At most 50 characters");
      expect(c.messageOf("Reason in Arabic")).toBe("Reason names must be different");

      await c.type(c.input("Reason in English")!, "OTHER");
      expect(c.messageOf("Reason in English")).toBe("Reason names must be different");
    });

    it("stops offering Add at 10 reasons, and says so", async () => {
      const c = await mountCard(SettingsCancelReasonsCard, { data: manyReasons(10) });

      expect(button(c, "Add reason")).toBeUndefined();
      expect(c.el.textContent).toContain("You can have up to 10 reasons.");
    });
  });

  describe("edit", () => {
    it("opens the reason with both names filled in", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);

      c.all(".chip__name")[3].click();
      await c.settle();

      expect(c.input("Reason in English")?.value).toBe("Other");
      expect(c.input("Reason in Arabic")?.value).toBe("أخرى");
      expect(c.all(".chip")[3].classList).toContain("chip--active");
    });

    it("renames it in place and keeps its id", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      c.all(".chip__name")[3].click();
      await c.settle();

      await c.type(c.input("Reason in English")!, "Something else");
      button(c, "Done")!.click();
      await c.settle();

      expect(c.service.draft()!.cancelReasons[3]).toMatchObject({
        id: 4,
        nameEn: "Something else",
        nameAr: "أخرى",
      });
    });

    it("lets a reason keep its own name (it isn't a duplicate of itself)", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      c.all(".chip__name")[0].click();
      await c.settle();

      button(c, "Done")!.click();
      await c.settle();

      expect(c.q(".editor")).toBeNull();
      expect(c.service.dirty()).toBe(false);
    });

    it("moves a reason earlier or later, and the editor follows it", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      c.all(".chip__name")[1].click();
      await c.settle();

      button(c, "Move later")!.click();
      await c.settle();
      expect(names(c)).toEqual([
        "Change of plans",
        "Want another time",
        "Booked by mistake",
        "Other",
      ]);
      expect(c.all(".chip")[2].classList).toContain("chip--active");

      button(c, "Move earlier")!.click();
      button(c, "Move earlier")!.click();
      await c.settle();
      expect(names(c)).toEqual([
        "Booked by mistake",
        "Change of plans",
        "Want another time",
        "Other",
      ]);
      expect(button(c, "Move earlier")!.hasAttribute("disabled")).toBe(true);
    });

    it("cannot move the last one later", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      c.all(".chip__name")[3].click();
      await c.settle();

      expect(button(c, "Move later")!.hasAttribute("disabled")).toBe(true);
    });
  });

  describe("problems found on the list", () => {
    it("spells out a name problem under the chips, after Save, and marks the chip", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      const list: CancelReasonDraft[] = [
        ...c.service.draft()!.cancelReasons,
        { id: null, nameAr: "", nameEn: "Emergency" },
      ];
      c.service.update({ cancelReasons: list });
      await c.settle();
      expect(c.q(".problem")).toBeNull();

      c.service.save().subscribe();
      await c.settle();

      expect(c.q(".problem")?.textContent?.trim()).toBe("Emergency (Arabic): Required");
      expect(c.all(".chip")[4].classList).toContain("chip--problem");
      expect(c.all(".chip")[0].classList).not.toContain("chip--problem");
    });

    it("says it when two reasons have the same name", async () => {
      const c = await mountCard(SettingsCancelReasonsCard);
      c.service.update({
        cancelReasons: [
          ...c.service.draft()!.cancelReasons,
          { id: null, nameAr: "جديد", nameEn: "other" },
        ],
      });

      c.service.save().subscribe();
      await c.settle();

      expect(c.q(".problem")?.textContent?.trim()).toBe("Reason names must be different");
    });
  });

  it("is read-only without Setting.Edit: chips can't be opened or removed, nothing can be added", async () => {
    const c = await mountCard(SettingsCancelReasonsCard, { granted: [PERMISSIONS.Setting.View] });

    expect(chips(c)).toHaveLength(4);
    expect(c.all(".chip__name").every((n) => n.hasAttribute("disabled"))).toBe(true);
    expect(c.all(".chip__remove")).toHaveLength(0);
    expect(button(c, "Add reason")).toBeUndefined();
  });

  it("speaks Arabic", async () => {
    const c = await mountCard(SettingsCancelReasonsCard, { lang: "ar" });

    expect(c.q("h2")?.textContent?.trim()).toBe("أسباب الإلغاء");
    expect(button(c, "إضافة سبب")).toBeDefined();
  });
});
