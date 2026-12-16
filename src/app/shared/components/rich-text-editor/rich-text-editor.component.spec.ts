import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import type Quill from "quill";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../../assets/i18n/en.json";
import { RichTextEditorComponent, normalizeLink } from "./rich-text-editor.component";

@Component({
  standalone: true,
  imports: [RichTextEditorComponent],
  template: `<app-rich-text-editor
    label="Terms"
    [rtl]="rtl()"
    [value]="value()"
    [resetKey]="resetKey()"
    [disabled]="disabled()"
    [errorMessage]="error()"
    (valueChange)="emitted.push($event)"
  />`,
})
class Host {
  rtl = signal(false);
  value = signal("");
  resetKey = signal(0);
  disabled = signal(false);
  error = signal("");
  emitted: string[] = [];
}

describe("normalizeLink", () => {
  it("keeps http(s), mailto and tel addresses", () => {
    expect(normalizeLink("https://odel.com/terms")).toBe("https://odel.com/terms");
    expect(normalizeLink(" HTTP://odel.com ")).toBe("HTTP://odel.com");
    expect(normalizeLink("mailto:hello@odel.com")).toBe("mailto:hello@odel.com");
    expect(normalizeLink("tel:+201001234567")).toBe("tel:+201001234567");
  });

  it("adds https:// to a bare address", () => {
    expect(normalizeLink("odel.com/terms")).toBe("https://odel.com/terms");
  });

  it("refuses scripts, data links, other schemes, nothing and plain words", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,x",
      "ftp://x.com",
      "",
      "   ",
      "hello",
      "a b.com",
    ]) {
      expect(normalizeLink(bad)).toBeNull();
    }
  });
});

describe("RichTextEditorComponent", () => {
  let fixture: ComponentFixture<Host>;

  const host = () => fixture.componentInstance;
  const el = () => fixture.nativeElement as HTMLElement;
  const quill = () =>
    (fixture.debugElement.children[0].componentInstance as unknown as { quill: Quill | null })
      .quill!;
  const btn = (label: string) =>
    el().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const last = () => host().emitted.at(-1);

  async function mount(setup: (h: Host) => void = () => undefined) {
    fixture = TestBed.createComponent(Host);
    setup(fixture.componentInstance);
    fixture.detectChanges();
    // Quill is loaded on demand: wait until the editor has started
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(btn("Bold").disabled).toBe(false);
    });
  }
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  /** Types the way a user does: through Quill, with the "user" source. */
  const typeText = (text: string, at = quill().getLength() - 1) =>
    quill().insertText(at, text, "user");

  beforeEach(() => {
    // jsdom has no layout: Quill asks the DOM for these when it moves the cursor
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

    TestBed.configureTestingModule({ imports: [Host, TranslateModule.forRoot()] });
    const t = TestBed.inject(TranslateService);
    t.setTranslation("en", en);
    t.use("en");
  });

  afterEach(() => vi.restoreAllMocks());

  describe("start", () => {
    it("loads on demand: the toolbar is off until the editor is ready, then on", async () => {
      fixture = TestBed.createComponent(Host);
      fixture.detectChanges();
      expect(btn("Bold").disabled).toBe(true);

      await vi.waitFor(
        () => {
          fixture.detectChanges();
          expect(btn("Bold").disabled).toBe(false);
        },
        // Quill is dynamically `import()`-ed on first use and is ~200KB —
        // under a heavily loaded test runner (the full suite running in
        // parallel) that one-time load can take longer than the default
        // waitFor/test timeouts.
        { timeout: 20000 },
      );
    }, 25000);

    it("names the editor and its toolbar for screen readers", async () => {
      await mount();

      expect(el().querySelector("[role=toolbar]")?.getAttribute("aria-label")).toBe(
        "Formatting for Terms",
      );
      const root = el().querySelector(".ql-editor")!;
      expect(root.getAttribute("role")).toBe("textbox");
      expect(root.getAttribute("aria-multiline")).toBe("true");
      expect(root.getAttribute("aria-label")).toBe("Terms");
    });

    it("shows the document it is given, and loading it is not an edit", async () => {
      await mount((h) =>
        h.value.set("<h2>Terms &amp; Conditions</h2><p>Full payment is required up front.</p>"),
      );

      expect(el().querySelector(".ql-editor h2")?.textContent).toBe("Terms & Conditions");
      expect(el().querySelector(".ql-editor")?.textContent).toContain(
        "Full payment is required up front.",
      );
      expect(host().emitted).toEqual([]);
    });

    it("starts empty when there is no document", async () => {
      await mount();

      expect(quill().getText()).toBe("\n");
      expect(host().emitted).toEqual([]);
    });
  });

  describe("what it writes", () => {
    it("emits clean HTML for what the user types — spaces stay spaces", async () => {
      await mount();

      typeText("Full payment is required");

      expect(last()).toBe("<p>Full payment is required</p>");
      expect(last()).not.toContain("&nbsp;");
    });

    it("emits an empty string, not <p></p>, when everything is deleted", async () => {
      await mount((h) => h.value.set("<p>Hi</p>"));

      quill().deleteText(0, quill().getLength(), "user");

      expect(last()).toBe("");
    });

    it("keeps formatting of a loaded document through an edit: headings, lists, links, direction", async () => {
      const doc =
        '<h2 dir="rtl">عنوان</h2><ul><li>بند</li></ul><p><a href="https://odel.com" rel="noopener noreferrer" target="_blank">رابط</a></p>';
      await mount((h) => h.value.set(doc));

      typeText("!", 0);

      expect(last()).toContain('<h2 dir="rtl">!عنوان</h2>');
      expect(last()).toContain("<ul><li>بند</li></ul>");
      expect(last()).toContain('href="https://odel.com"');
    });

    it('an Arabic editor writes dir="rtl" on every paragraph', async () => {
      await mount((h) => h.rtl.set(true));

      typeText("الدفع الكامل مطلوب");
      quill().insertText(quill().getLength() - 1, "\nفقرة ثانية", "user");

      expect(last()).toBe('<p dir="rtl">الدفع الكامل مطلوب</p><p dir="rtl">فقرة ثانية</p>');
    });

    it("an English editor adds no dir of its own", async () => {
      await mount();

      typeText("Hello");

      expect(last()).not.toContain("dir=");
    });
  });

  describe("toolbar", () => {
    it("Bold and Italic format the selection, and press again to turn off", async () => {
      await mount((h) => h.value.set("<p>Hello world</p>"));
      quill().setSelection(0, 5);

      btn("Bold").click();
      await settle();
      expect(last()).toBe("<p><strong>Hello</strong> world</p>");
      expect(btn("Bold").getAttribute("aria-pressed")).toBe("true");

      btn("Bold").click();
      await settle();
      expect(last()).toBe("<p>Hello world</p>");
      expect(btn("Bold").getAttribute("aria-pressed")).toBe("false");

      btn("Italic").click();
      await settle();
      expect(last()).toBe("<p><em>Hello</em> world</p>");
    });

    it("Heading and Subheading turn the paragraph into h2 / h3, and back", async () => {
      await mount((h) => h.value.set("<p>Title</p>"));
      quill().setSelection(0, 0);

      btn("Heading").click();
      await settle();
      expect(last()).toBe("<h2>Title</h2>");

      btn("Subheading").click();
      await settle();
      expect(last()).toBe("<h3>Title</h3>");

      btn("Subheading").click();
      await settle();
      expect(last()).toBe("<p>Title</p>");
    });

    it("makes bulleted and numbered lists, and back", async () => {
      await mount((h) => h.value.set("<p>One</p>"));
      quill().setSelection(0, 0);

      btn("Bulleted list").click();
      await settle();
      expect(last()).toBe("<ul><li>One</li></ul>");

      btn("Numbered list").click();
      await settle();
      expect(last()).toBe("<ol><li>One</li></ol>");

      btn("Numbered list").click();
      await settle();
      expect(last()).toBe("<p>One</p>");
    });

    it("Clear formatting wipes the formatting of the selection (heading and bold), and nothing else", async () => {
      await mount((h) => h.value.set("<h2><strong>Title</strong></h2><h3>Other</h3>"));
      quill().setSelection(0, 5);

      btn("Clear formatting").click();
      await settle();

      expect(last()).toBe("<p>Title</p><h3>Other</h3>");
    });

    it("with nothing selected it clears the paragraph the cursor is in", async () => {
      await mount((h) => h.value.set("<h2><strong>Title</strong></h2><h3>Other</h3>"));
      quill().setSelection(7, 0); // inside "Other"

      btn("Clear formatting").click();
      await settle();

      expect(last()).toBe("<h2><strong>Title</strong></h2><p>Other</p>");
    });

    it("Undo and Redo walk back and forth through the user's edits only", async () => {
      await mount((h) => h.value.set("<p>Hi</p>"));
      typeText(" there");
      expect(last()).toBe("<p>Hi there</p>");

      btn("Undo").click();
      await settle();
      expect(last()).toBe("<p>Hi</p>");

      btn("Redo").click();
      await settle();
      expect(last()).toBe("<p>Hi there</p>");
    });

    it("Undo cannot go back past the loaded document", async () => {
      await mount((h) => h.value.set("<p>Hi</p>"));

      btn("Undo").click();
      await settle();

      expect(quill().getText()).toBe("Hi\n");
      expect(host().emitted).toEqual([]);
    });

    it("an English editor can mark a paragraph right-to-left; an Arabic one has no such button", async () => {
      await mount((h) => h.value.set("<p>مرحبا</p>"));
      quill().setSelection(0, 0);

      btn("Right-to-left paragraph").click();
      await settle();
      expect(last()).toBe('<p dir="rtl">مرحبا</p>');
      expect(btn("Right-to-left paragraph").getAttribute("aria-pressed")).toBe("true");

      btn("Right-to-left paragraph").click();
      await settle();
      expect(last()).toBe("<p>مرحبا</p>");

      host().rtl.set(true);
      await settle();
      expect(el().querySelector('button[aria-label="Right-to-left paragraph"]')).toBeNull();
    });
  });

  describe("links", () => {
    const linkInput = () => el().querySelector<HTMLInputElement>(".rte__link-input")!;
    const type = async (text: string) => {
      linkInput().value = text;
      linkInput().dispatchEvent(new Event("input"));
      await settle();
    };
    const linkButton = (label: string) =>
      Array.from(el().querySelectorAll<HTMLButtonElement>(".rte__link-btn")).find(
        (b) => b.textContent?.trim() === label,
      )!;

    it("links the selected text", async () => {
      await mount((h) => h.value.set("<p>Read our terms</p>"));
      quill().setSelection(9, 5);

      btn("Link").click();
      await settle();
      await type("odel.com/terms");
      linkButton("Apply").click();
      await settle();

      expect(last()).toContain('<a href="https://odel.com/terms"');
      expect(last()).toContain(">terms</a>");
      expect(el().querySelector(".rte__link")).toBeNull();
    });

    it("with nothing selected, the address itself becomes the link", async () => {
      await mount((h) => h.value.set("<p>See </p>"));
      quill().setSelection(4, 0);

      btn("Link").click();
      await settle();
      await type("https://odel.com");
      linkButton("Apply").click();
      await settle();

      expect(last()).toContain('<a href="https://odel.com"');
    });

    it("refuses a script link and says why, without changing the text", async () => {
      await mount((h) => h.value.set("<p>Click</p>"));
      quill().setSelection(0, 5);

      btn("Link").click();
      await settle();
      await type("javascript:alert(1)");
      linkButton("Apply").click();
      await settle();

      expect(el().querySelector(".rte__link-error")?.textContent).toContain("Enter a web address");
      expect(linkInput().getAttribute("aria-invalid")).toBe("true");
      expect(host().emitted).toEqual([]);

      await type("https://ok.com"); // typing clears the complaint
      expect(el().querySelector(".rte__link-error")).toBeNull();
    });

    it("removes a link, the whole of it, from a cursor inside it", async () => {
      await mount((h) => h.value.set('<p>Go <a href="https://odel.com">odel site</a> now</p>'));
      quill().setSelection(6, 0);

      btn("Link").click();
      await settle();
      expect(linkInput().value).toBe("https://odel.com");
      linkButton("Remove link").click();
      await settle();

      expect(last()).toBe("<p>Go odel site now</p>");
    });

    it("Cancel and Escape close the bar and change nothing", async () => {
      await mount((h) => h.value.set("<p>Text</p>"));
      quill().setSelection(0, 4);

      btn("Link").click();
      await settle();
      linkButton("Cancel").click();
      await settle();
      expect(el().querySelector(".rte__link")).toBeNull();

      btn("Link").click();
      await settle();
      linkInput().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await settle();
      expect(el().querySelector(".rte__link")).toBeNull();
      expect(host().emitted).toEqual([]);
    });
  });

  describe("from outside", () => {
    it("redraws when resetKey changes, without counting it as an edit", async () => {
      await mount((h) => h.value.set("<p>Saved</p>"));
      typeText(" and edited");
      host().emitted.length = 0;

      host().value.set("<p>Saved</p>");
      host().resetKey.update((k) => k + 1);
      await settle();

      expect(quill().getText()).toBe("Saved\n");
      expect(host().emitted).toEqual([]);
    });

    it("does not redraw when only the value changes (the cursor must not jump while typing)", async () => {
      await mount((h) => h.value.set("<p>Saved</p>"));

      host().value.set("<p>Something else</p>");
      await settle();

      expect(quill().getText()).toBe("Saved\n");
    });

    it("can be turned off: no typing, no toolbar", async () => {
      await mount();
      host().disabled.set(true);
      await settle();

      expect(quill().isEnabled()).toBe(false);
      expect(btn("Bold").disabled).toBe(true);
      expect(el().querySelector(".rte--disabled")).not.toBeNull();

      host().disabled.set(false);
      await settle();
      expect(quill().isEnabled()).toBe(true);
    });

    it("shows a problem under the editor and marks it", async () => {
      await mount();

      host().error.set("At most 200,000 characters");
      await settle();

      expect(el().querySelector(".rte__error")?.textContent).toContain(
        "At most 200,000 characters",
      );
      expect(el().querySelector(".rte--error")).not.toBeNull();
    });
  });

  it("drops what it cannot show: a pasted image and a table become nothing, text stays", async () => {
    await mount((h) => h.value.set('<p>Text</p><p><img src="data:image/png;base64,AAAA"></p>'));

    typeText("!", 0);

    expect(last()).not.toContain("<img");
    expect(last()).not.toContain("base64");
    expect(last()).toContain("!Text");
  });
});
