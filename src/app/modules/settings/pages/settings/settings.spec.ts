import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import type Quill from "quill";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Subject, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ar from "../../../../../assets/i18n/ar.json";
import en from "../../../../../assets/i18n/en.json";
import { PERMISSIONS } from "@core/auth/permissions";
import { NotificationService } from "@core/services/notification.service";
import { AuthService } from "../../../auth/service/auth.service";
import { RichTextEditorComponent } from "@shared/components/rich-text-editor/rich-text-editor.component";
import { SettingsData } from "../../model/settings.model";
import { SETTINGS_REPOSITORY } from "../../repository/settings.repository";
import { SettingsService } from "../../service/settings.service";
import { settingsFixture } from "../../utils/settings.fixture";
import { SettingsPage } from "./settings";

const ok = <T>(data: T) => ({
  status: true,
  statusCode: 200,
  message: "",
  data,
  meta: null,
  errors: null,
});

describe("SettingsPage", () => {
  let fixture: ComponentFixture<SettingsPage>;
  let getSettings: ReturnType<typeof vi.fn>;
  let updateSettings: ReturnType<typeof vi.fn>;
  let getPolicies: ReturnType<typeof vi.fn>;
  let updatePolicies: ReturnType<typeof vi.fn>;
  let granted: string[];
  let observed: Array<{ cb: IntersectionObserverCallback; els: Element[] }>;
  let scrolled: Array<{ id: string; opts: unknown }>;

  const el = () => fixture.nativeElement as HTMLElement;
  const q = (s: string) => el().querySelector<HTMLElement>(s);
  const buttons = () => Array.from(el().querySelectorAll<HTMLButtonElement>("app-button button"));
  const button = (label: string) => buttons().find((b) => b.textContent?.trim() === label);
  const menu = () => Array.from(el().querySelectorAll<HTMLButtonElement>(".menu__item"));

  async function open(data: SettingsData = settingsFixture()) {
    getSettings.mockReturnValue(of(ok(data)));
    fixture = TestBed.createComponent(SettingsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const service = () => TestBed.inject(SettingsService);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    granted = [PERMISSIONS.Setting.View, PERMISSIONS.Setting.Edit];
    getSettings = vi.fn();
    updateSettings = vi.fn(() => of(ok(null)));
    getPolicies = vi.fn(() =>
      of(
        ok({
          termsAr: "<p>أ</p>",
          termsEn: "<p>T</p>",
          privacyPolicyAr: null,
          privacyPolicyEn: "<p>P</p>",
          updatedAt: "2026-11-27T08:00:00Z",
        }),
      ),
    );
    updatePolicies = vi.fn(() => of(ok(null)));
    observed = [];
    scrolled = [];

    // jsdom has neither of these
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private cb: IntersectionObserverCallback) {}
        observe(e: Element) {
          let entry = observed.find((o) => o.cb === this.cb);
          if (!entry) observed.push((entry = { cb: this.cb, els: [] }));
          entry.els.push(e);
        }
        disconnect() {
          observed = observed.filter((o) => o.cb !== this.cb);
        }
      },
    );
    Element.prototype.scrollIntoView = function (this: Element, opts?: unknown) {
      scrolled.push({ id: this.id, opts });
    };

    TestBed.configureTestingModule({
      imports: [SettingsPage, TranslateModule.forRoot()],
      providers: [
        {
          provide: SETTINGS_REPOSITORY,
          useValue: { getSettings, updateSettings, getPolicies, updatePolicies },
        },
        { provide: AuthService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
        { provide: NotificationService, useValue: { success: vi.fn(), warning: vi.fn() } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.setTranslation("ar", ar);
    translate.use("en");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem("odl_lang");
  });

  describe("header", () => {
    it("shows the title and subtitle", async () => {
      await open();

      expect(q("h1")?.textContent).toBe("Settings");
      expect(q(".ph__subtitle")?.textContent).toContain("Salon settings for all branches");
    });

    it("says 'All saved' with the last save time as a tooltip", async () => {
      await open();

      expect(q(".save-state")?.textContent?.trim()).toBe("All saved");
      expect(q(".save-state")?.getAttribute("title")).toBe("Last saved Nov 26, 12:15 PM");
    });

    it("says 'Not saved yet' when the settings were never saved", async () => {
      await open(settingsFixture({ updatedAt: null }));

      expect(q(".save-state")?.textContent?.trim()).toBe("Not saved yet");
      expect(q(".save-state")?.getAttribute("title")).toBeNull();
    });

    it("says 'Unsaved changes' as soon as a field is edited", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();

      expect(q(".save-state")?.textContent?.trim()).toBe("Unsaved changes");
    });

    it("hides the save state and the buttons until the settings are read", () => {
      getSettings.mockReturnValue(new Subject());
      fixture = TestBed.createComponent(SettingsPage);
      fixture.detectChanges();

      expect(q(".save-state")).toBeNull();
      expect(button("Save settings")).toBeUndefined();
    });
  });

  describe("Save settings / Discard", () => {
    it("Save is off while nothing changed, and Discard isn't there", async () => {
      await open();

      expect(button("Save settings")?.disabled).toBe(true);
      expect(button("Discard changes")).toBeUndefined();
    });

    it("an edit turns Save on and brings Discard in", async () => {
      await open();
      service().update({ slotMinutes: 45 });
      await settle();

      expect(button("Save settings")?.disabled).toBe(false);
      expect(button("Discard changes")).toBeDefined();
    });

    it("Save sends the page, then goes back to 'All saved'", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();
      getSettings.mockReturnValue(
        of(ok(settingsFixture({ bufferMinutes: 15, updatedAt: "2026-11-30T10:00:00Z" }))),
      );

      button("Save settings")!.click();
      await settle();

      expect(updateSettings).toHaveBeenCalledTimes(1);
      expect(updateSettings.mock.calls[0][0].bufferMinutes).toBe(15);
      expect(q(".save-state")?.textContent?.trim()).toBe("All saved");
      expect(button("Save settings")?.disabled).toBe(true);
    });

    it("Discard puts the saved values back", async () => {
      await open();
      service().update({ slotMinutes: 45 });
      await settle();

      button("Discard changes")!.click();
      await settle();

      expect(service().draft()!.slotMinutes).toBe(30);
      expect(q(".save-state")?.textContent?.trim()).toBe("All saved");
      expect(button("Discard changes")).toBeUndefined();
    });

    it("is read-only without Setting.Edit: no Save, no Discard", async () => {
      granted = [PERMISSIONS.Setting.View];
      await open();
      service().update({ slotMinutes: 45 });
      await settle();

      expect(button("Save settings")).toBeUndefined();
      expect(button("Discard changes")).toBeUndefined();
      expect(q(".save-state")).not.toBeNull();
    });
  });

  describe("states", () => {
    it("shows skeletons while reading", () => {
      getSettings.mockReturnValue(new Subject());
      fixture = TestBed.createComponent(SettingsPage);
      fixture.detectChanges();

      expect(q(".layout")?.getAttribute("aria-busy")).toBe("true");
      expect(menu()).toHaveLength(0);
    });

    it("shows the failed state and reads again on retry", async () => {
      getSettings.mockReturnValue(throwError(() => ({ status: 500 })));
      fixture = TestBed.createComponent(SettingsPage);
      fixture.detectChanges();
      await settle();
      expect(q("app-failed-state")).not.toBeNull();
      expect(menu()).toHaveLength(0);

      getSettings.mockReturnValue(of(ok(settingsFixture())));
      q("app-failed-state button")!.click();
      await settle();

      expect(q("app-failed-state")).toBeNull();
      expect(menu()).toHaveLength(7);
    });
  });

  describe("sections menu", () => {
    it("lists the seven sections of the design, each with a card to jump to", async () => {
      await open();

      expect(menu().map((m) => m.textContent?.trim())).toEqual([
        "Booking",
        "Cancellation & penalty",
        "Points",
        "Notifications",
        "Cancel reasons",
        "Customers",
        "Payment",
      ]);
      expect(Array.from(el().querySelectorAll(".card-anchor")).map((c) => c.id)).toEqual([
        "booking",
        "cancellation",
        "points",
        "notifications",
        "cancel-reasons",
        "customers",
        "payment",
      ]);
      expect(
        Array.from(el().querySelectorAll("app-details-section h2")).map((h) =>
          h.textContent?.trim(),
        ),
      ).toEqual(menu().map((m) => m.textContent?.trim()));
    });

    it("starts on Booking", async () => {
      await open();

      expect(menu()[0].getAttribute("aria-current")).toBe("location");
      expect(menu()[0].classList).toContain("menu__item--active");
    });

    it("a click scrolls to the card and highlights it right away", async () => {
      await open();

      menu()[2].click();
      await settle();

      expect(scrolled).toEqual([{ id: "points", opts: { behavior: "smooth", block: "start" } }]);
      expect(menu()[2].classList).toContain("menu__item--active");
      expect(menu()[0].getAttribute("aria-current")).toBeNull();
    });

    it("jumps without animation when the user prefers reduced motion", async () => {
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      await open();

      menu()[1].click();

      expect(scrolled[0].opts).toEqual({ behavior: "auto", block: "start" });
    });

    it("follows the scroll: the first card in view (in page order) is the active one", async () => {
      await open();
      const entry = observed[0];
      expect(entry.els).toHaveLength(7);
      const at = (id: string) => entry.els.find((e) => e.id === id)!;

      entry.cb(
        [
          { target: at("notifications"), isIntersecting: true },
          { target: at("cancel-reasons"), isIntersecting: true },
        ] as IntersectionObserverEntry[],
        {} as IntersectionObserver,
      );
      await settle();
      expect(menu()[3].classList).toContain("menu__item--active");

      // Notifications scrolls out: the next one in view takes over
      entry.cb(
        [{ target: at("notifications"), isIntersecting: false }] as IntersectionObserverEntry[],
        {} as IntersectionObserver,
      );
      await settle();
      expect(menu()[4].classList).toContain("menu__item--active");

      // nothing in view (between cards): the highlight stays where it was
      entry.cb(
        [{ target: at("cancel-reasons"), isIntersecting: false }] as IntersectionObserverEntry[],
        {} as IntersectionObserver,
      );
      await settle();
      expect(menu()[4].classList).toContain("menu__item--active");
    });

    it("stops watching when the page closes", async () => {
      await open();
      expect(observed).toHaveLength(1);

      fixture.destroy();

      expect(observed).toHaveLength(0);
    });
  });

  describe("leaving with unsaved changes", () => {
    const leaveModal = () =>
      q("app-confirm-modal [role=dialog], app-confirm-modal .modal, app-confirm-modal");
    const modalButton = (label: string) =>
      Array.from(el().querySelectorAll<HTMLButtonElement>("app-confirm-modal button")).find(
        (b) => b.textContent?.trim() === label,
      );

    it("lets the user go at once when nothing changed", async () => {
      await open();

      expect(fixture.componentInstance.canLeave()).toBe(true);
      expect(modalButton("Keep editing")).toBeUndefined();
    });

    it("asks first when there are unsaved changes", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();

      let answer: boolean | undefined;
      (fixture.componentInstance.canLeave() as Promise<boolean>).then((a) => (answer = a));
      await settle();

      expect(leaveModal()?.textContent).toContain("Leave without saving?");
      expect(leaveModal()?.textContent).toContain("If you leave now, they will be lost.");
      expect(answer).toBeUndefined();
    });

    it("'Keep editing' stays, closes the dialog and keeps the edits", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();
      const result = fixture.componentInstance.canLeave() as Promise<boolean>;
      await settle();

      modalButton("Keep editing")!.click();
      await settle();

      expect(await result).toBe(false);
      expect(modalButton("Keep editing")).toBeUndefined();
      expect(service().dirty()).toBe(true);
    });

    it("'Leave without saving' lets the user go", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();
      const result = fixture.componentInstance.canLeave() as Promise<boolean>;
      await settle();

      modalButton("Leave without saving")!.click();
      await settle();

      expect(await result).toBe(true);
      expect(modalButton("Leave without saving")).toBeUndefined();
    });

    it("asks nothing once the changes are saved", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();
      getSettings.mockReturnValue(
        of(ok(settingsFixture({ bufferMinutes: 15, updatedAt: "2026-11-30T10:00:00Z" }))),
      );
      button("Save settings")!.click();
      await settle();

      expect(fixture.componentInstance.canLeave()).toBe(true);
    });

    it("warns before the tab is closed or reloaded, but only while something is unsaved", async () => {
      await open();
      const unload = () => {
        const e = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      };
      expect(unload()).toBe(false);

      service().update({ bufferMinutes: 15 });
      await settle();
      expect(unload()).toBe(true);

      service().discard();
      await settle();
      expect(unload()).toBe(false);
    });
  });

  describe("a Save that finds problems", () => {
    it("focuses the first field that needs attention, in page order, and sends nothing", async () => {
      await open();
      // problems in Booking (slot) and Payment (both methods off): Booking comes first
      service().update({
        slotMinutes: 1,
        instaPayEnabled: false,
        walletsEnabled: false,
        cardEnabled: false,
      });
      await settle();

      button("Save settings")!.click();
      await settle();

      expect(updateSettings).not.toHaveBeenCalled();
      const input = document.activeElement as HTMLInputElement;
      expect(input.getAttribute("aria-label")).toBe("Time slots every");
      expect(scrolled.some((s) => s.opts && (s.opts as { block: string }).block === "center")).toBe(
        true,
      );
    });

    it("scrolls to a problem under no box, like the payment warning", async () => {
      await open();
      service().update({ instaPayEnabled: false, walletsEnabled: false, cardEnabled: false });
      await settle();

      button("Save settings")!.click();
      await settle();

      expect(updateSettings).not.toHaveBeenCalled();
      expect(scrolled.some((s) => (s.opts as { block: string }).block === "center")).toBe(true);
    });

    it("focuses the field the server complained about", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();
      updateSettings.mockReturnValue(
        throwError(() => ({
          status: 400,
          error: { errors: { bufferMinutes: "Too long for this salon" } },
        })),
      );

      button("Save settings")!.click();
      await settle();

      expect((document.activeElement as HTMLInputElement).getAttribute("aria-label")).toBe(
        "Buffer after each session",
      );
      expect(el().textContent).toContain("Too long for this salon");
    });

    it("does not move the page when the save simply fails (the interceptor explains it)", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await settle();
      updateSettings.mockReturnValue(throwError(() => ({ status: 500 })));
      scrolled.length = 0;

      button("Save settings")!.click();
      await settle();

      expect(scrolled).toEqual([]);
    });
  });

  describe("Terms & privacy tab", () => {
    const tabButton = (label: string) =>
      Array.from(el().querySelectorAll<HTMLButtonElement>("[role=tab]")).find((t) =>
        t.textContent?.trim().startsWith(label),
      )!;
    const policyEditors = () =>
      fixture.debugElement.queryAll(By.directive(RichTextEditorComponent));
    const goToPolicies = async () => {
      tabButton("Terms & privacy").click();
      await vi.waitFor(
        () => {
          fixture.detectChanges();
          expect(policyEditors()).toHaveLength(4);
          expect(
            policyEditors().every((e) => (e.componentInstance as { ready(): boolean }).ready()),
          ).toBe(true);
        },
        // Quill is dynamically `import()`-ed on first use — see the same
        // note in policies-tab.spec.ts.
        { timeout: 20000 },
      );
    };
    const quillOf = (i: number) =>
      (policyEditors()[i].componentInstance as unknown as { quill: Quill }).quill;

    beforeEach(() => {
      const rect = {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        toJSON: () => ({}),
      };
      Range.prototype.getBoundingClientRect = () => rect as DOMRect;
      Range.prototype.getClientRects = () =>
        ({
          length: 0,
          item: () => null,
          [Symbol.iterator]: [][Symbol.iterator],
        }) as unknown as DOMRectList;
    });

    it("offers two tabs, starting on Settings, and does not read the policies until the tab is opened", async () => {
      await open();

      expect(
        Array.from(el().querySelectorAll("[role=tab]")).map((t) => t.textContent?.trim()),
      ).toEqual(["Settings", "Terms & privacy"]);
      expect(tabButton("Settings").getAttribute("aria-selected")).toBe("true");
      expect(el().querySelector(".menu")).not.toBeNull();
      expect(getPolicies).not.toHaveBeenCalled();
    });

    it("opens the editors in place of the cards (and the left menu), and back again", async () => {
      await open();

      await goToPolicies();
      expect(tabButton("Terms & privacy").getAttribute("aria-selected")).toBe("true");
      expect(q(".menu")).toBeNull();
      expect(q("app-settings-booking-card")).toBeNull();

      tabButton("Settings").click();
      await settle();
      expect(q(".menu")).not.toBeNull();
      expect(q("app-settings-booking-card")).not.toBeNull();
    }, 25000); // the one-time Quill import inside goToPolicies() can be slow under heavy parallel test load

    it("the header follows the tab: its own saved time, its own Save, its own Discard", async () => {
      await open();
      await goToPolicies();

      expect(q(".save-state")?.textContent?.trim()).toBe("All saved");
      expect(q(".save-state")?.getAttribute("title")).toBe("Last saved Nov 27, 10:00 AM"); // the policies' own time
      expect(button("Save settings")?.disabled).toBe(true);

      quillOf(0).insertText(0, "New ", "user");
      await settle();
      expect(q(".save-state")?.textContent?.trim()).toBe("Unsaved changes");
      expect(button("Save settings")?.disabled).toBe(false);
      expect(button("Discard changes")).toBeDefined();
    });

    it("saves the policies, not the settings, from this tab", async () => {
      await open();
      await goToPolicies();
      quillOf(0).insertText(0, "New ", "user");
      await settle();

      button("Save settings")!.click();
      await settle();

      expect(updatePolicies).toHaveBeenCalledTimes(1);
      expect(updatePolicies.mock.calls[0][0].termsEn).toContain("New ");
      expect(updateSettings).not.toHaveBeenCalled();
    });

    it("Discard on this tab throws away the policy edits only", async () => {
      await open();
      service().update({ bufferMinutes: 15 }); // an unsaved settings edit, kept meanwhile
      await goToPolicies();
      quillOf(0).insertText(0, "oops ", "user");
      await settle();

      button("Discard changes")!.click();
      await settle();

      expect(quillOf(0).getText()).not.toContain("oops");
      expect(service().draft()!.bufferMinutes).toBe(15);
    });

    it("marks the other tab when it holds unsaved edits", async () => {
      await open();
      service().update({ bufferMinutes: 15 });
      await goToPolicies();

      expect(tabButton("Settings").querySelector(".tabs__label")?.textContent?.trim()).toBe(
        "Settings •",
      );
      expect(tabButton("Settings").getAttribute("title")).toBe("unsaved changes");
      expect(tabButton("Settings").querySelector(".sr-only")?.textContent).toContain(
        "unsaved changes",
      );
      expect(tabButton("Terms & privacy").getAttribute("title")).toBeNull();
      expect(tabButton("Terms & privacy").querySelector(".sr-only")).toBeNull();
    });

    it("asks before leaving when only the policies are unsaved, and not when nothing is", async () => {
      await open();
      await goToPolicies();
      expect(fixture.componentInstance.canLeave()).toBe(true);

      quillOf(0).insertText(0, "New ", "user");
      await settle();
      const answer = fixture.componentInstance.canLeave();

      expect(answer).toBeInstanceOf(Promise);
      await settle();
      expect(el().querySelector("app-confirm-modal")?.textContent).toContain(
        "Leave without saving?",
      );
    });

    it("warns before the tab is closed while policy edits are unsaved", async () => {
      await open();
      await goToPolicies();
      const unload = () => {
        const e = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      };
      expect(unload()).toBe(false);

      quillOf(0).insertText(0, "New ", "user");
      await settle();

      expect(unload()).toBe(true);
    });

    it("a policy Save that the server refuses focuses the editor it names", async () => {
      await open();
      await goToPolicies();
      quillOf(0).insertText(0, "x", "user");
      await settle();
      updatePolicies.mockReturnValue(
        throwError(() => ({
          status: 400,
          error: { errors: { termsEn: "Too long for this salon" } },
        })),
      );

      button("Save settings")!.click();
      await settle();

      expect(document.activeElement).toBe(
        policyEditors()[0].nativeElement.querySelector(".ql-editor"),
      );
    });
  });

  describe("Arabic", () => {
    it("translates the header, the badge and the menu", async () => {
      TestBed.inject(TranslateService).use("ar");
      await open();

      expect(q("h1")?.textContent).toBe("الإعدادات");
      expect(q(".save-state")?.textContent?.trim()).toBe("تم حفظ كل شيء");
      expect(menu()[0].textContent?.trim()).toBe("الحجز");
      expect(button("حفظ الإعدادات")).toBeDefined();
    });
  });
});
