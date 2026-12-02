import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewEncapsulation,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { TranslateModule } from "@ngx-translate/core";
import type Quill from "quill";

/** What the editor can format (anything else that is pasted in is dropped, images included). */
const FORMATS = ["header", "bold", "italic", "link", "list", "direction"];

/** True for an editor with no text and no image: "", `<p></p>`, `<p><br></p>`. */
function isBlank(html: string): boolean {
  const text = html
    .replace(/<img\b[^>]*>/gi, "x")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|\s/g, "");
  return text.length === 0;
}

/**
 * A link address the editor accepts: http(s), mailto or tel. A bare "odel.com/terms" gets https://.
 * Anything else (`javascript:`, `data:`…) is refused — the server removes those links anyway.
 */
export function normalizeLink(input: string): string | null {
  const url = input.trim();
  if (!url) return null;
  if (/^(https?:\/\/|mailto:|tel:)\S+$/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return null; // some other scheme
  return /^[^\s/]+\.[^\s/]+/.test(url) ? `https://${url}` : null;
}

/** Gives every top-level block without a direction `dir="rtl"` — an Arabic document says so itself. */
function withDefaultDirection(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  for (const el of Array.from(doc.body.children)) {
    if (!el.hasAttribute("dir")) el.setAttribute("dir", "rtl");
  }
  return doc.body.innerHTML;
}

let quillReady: Promise<typeof Quill> | null = null;

/** Loads Quill when the first editor needs it (not with the page), and registers the `dir` attribute. */
function loadQuill(): Promise<typeof Quill> {
  quillReady ??= import("quill").then(({ default: Q }) => {
    // Direction as the `dir="rtl"` attribute (the policies' format), not as a Quill-only class.
    Q.register("formats/direction", Q.import("attributors/attribute/direction"), true);
    return Q;
  });
  return quillReady;
}

/**
 * RichTextEditorComponent — a small rich-text editor for documents like the Terms and the Privacy
 * policy (Quill underneath, our own toolbar). Headings, bold, italic, bullet and numbered lists,
 * links and — in a left-to-right editor — right-to-left paragraphs.
 *
 *   <app-rich-text-editor label="Terms (Arabic)" [rtl]="true" [value]="html" [resetKey]="version"
 *     [errorMessage]="problem" (valueChange)="save($event)" />
 *
 * - `valueChange` carries clean HTML and fires only for what the USER does; loading a document never
 *   counts as an edit. An empty editor gives "" (never `<p><br></p>`).
 * - `value` is read when the editor starts and again whenever `resetKey` changes (a re-read after
 *   saving, Discard) — not while typing, so the cursor never jumps.
 * - `rtl` editors write `dir="rtl"` on every paragraph, as the API's own examples do.
 * - Quill is loaded the first time an editor appears, so pages without one don't pay for it.
 *
 * Not offered: tables, images (a pasted image is dropped — the API refuses base64), colours, fonts.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None, // Quill builds its own DOM, which emulated styles can't reach
  selector: "app-rich-text-editor",
  standalone: true,
  imports: [TranslateModule, FormsModule],
  templateUrl: "./rich-text-editor.component.html",
  styleUrl: "./rich-text-editor.component.scss",
})
export class RichTextEditorComponent implements OnDestroy {
  private readonly hostEl = viewChild.required<ElementRef<HTMLElement>>("editorHost");
  private readonly linkInput = viewChild<ElementRef<HTMLInputElement>>("linkInput");

  /** The document's HTML. Read at start and on every `resetKey` change. */
  readonly value = input<string>("");
  /** Accessible name of the editor and its toolbar ("Terms and conditions — Arabic"). Translated. */
  readonly label = input.required<string>();
  /** Arabic: paragraphs are right-to-left and saved with `dir="rtl"`. */
  readonly rtl = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly placeholder = input<string>("");
  readonly errorMessage = input<string>("");
  /** Changes when the page replaces the content from outside (a read, Discard): the editor redraws. */
  readonly resetKey = input<number>(0);

  readonly valueChange = output<string>();

  protected readonly ready = signal(false);
  /** The formats at the cursor — what the toolbar buttons show as on. */
  protected readonly formats = signal<Record<string, unknown>>({});
  protected readonly linkOpen = signal(false);
  protected readonly linkUrl = signal("");
  protected readonly linkInvalid = signal(false);

  private quill: Quill | null = null;
  private linkRange: { index: number; length: number } | null = null;
  private destroyed = false;

  constructor() {
    afterNextRender(() => void this.start());

    // A new `resetKey` means "the content changed from outside": draw `value` again.
    effect(() => {
      this.resetKey();
      const html = untracked(this.value);
      if (this.quill) this.draw(html);
    });
    effect(() => {
      const off = this.disabled();
      this.quill?.enable(!off);
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.quill = null;
  }

  private async start(): Promise<void> {
    const Q = await loadQuill();
    if (this.destroyed) return;

    const quill = new Q(this.hostEl().nativeElement, {
      modules: { toolbar: false, history: { userOnly: true } },
      formats: FORMATS,
      placeholder: this.placeholder(),
    });
    const root = quill.root;
    root.setAttribute("role", "textbox");
    root.setAttribute("aria-multiline", "true");
    root.setAttribute("aria-label", this.label());
    root.setAttribute("dir", this.rtl() ? "rtl" : "ltr");

    quill.on("text-change", (_delta, _old, source) => {
      this.refreshFormats();
      if (source === "user") this.valueChange.emit(this.html());
    });
    quill.on("selection-change", () => this.refreshFormats());

    this.quill = quill;
    this.draw(untracked(this.value));
    quill.enable(!untracked(this.disabled));
    this.ready.set(true);
  }

  /** Puts a document into the editor without it counting as an edit. */
  private draw(html: string): void {
    const quill = this.quill;
    if (!quill) return;
    quill.setContents(quill.clipboard.convert({ html: html || "" }), "silent");
    quill.history.clear();
    this.refreshFormats();
  }

  /** The document as clean HTML: spaces as spaces, "" when empty, `dir="rtl"` on each paragraph if Arabic. */
  private html(): string {
    const quill = this.quill;
    if (!quill) return "";
    // Quill writes every space as &nbsp;, which would stop the text wrapping where it is shown.
    const html = quill.getSemanticHTML().replace(/&nbsp;/g, " ");
    if (isBlank(html)) return "";
    return this.rtl() ? withDefaultDirection(html) : html;
  }

  private refreshFormats(): void {
    const quill = this.quill;
    const range = quill?.getSelection();
    if (quill && range) this.formats.set(quill.getFormat(range));
  }

  // ----- toolbar -----

  protected heading(level: 2 | 3): void {
    this.quill?.format("header", this.formats()["header"] === level ? false : level, "user");
  }

  protected toggle(name: "bold" | "italic"): void {
    this.quill?.format(name, !this.formats()[name], "user");
  }

  protected list(type: "bullet" | "ordered"): void {
    this.quill?.format("list", this.formats()["list"] === type ? false : type, "user");
  }

  protected direction(): void {
    this.quill?.format("direction", this.formats()["direction"] === "rtl" ? false : "rtl", "user");
  }

  protected undo(): void {
    this.quill?.history.undo();
  }

  protected redo(): void {
    this.quill?.history.redo();
  }

  /** Clears the formatting of the selection — or of the whole paragraph when nothing is selected. */
  protected clear(): void {
    const quill = this.quill;
    const range = quill?.getSelection();
    if (!quill || !range) return;
    if (range.length > 0) {
      quill.removeFormat(range.index, range.length, "user");
      return;
    }
    const [line] = quill.getLine(range.index);
    // the paragraph without its line break (counting it would add an empty paragraph)
    if (line) quill.removeFormat(quill.getIndex(line), Math.max(0, line.length() - 1), "user");
  }

  // ----- links -----

  protected openLink(): void {
    const quill = this.quill;
    if (!quill) return;
    const range = quill.getSelection(true);
    this.linkRange = { index: range.index, length: range.length };
    const current = this.formats()["link"];
    this.linkUrl.set(typeof current === "string" ? current : "");
    this.linkInvalid.set(false);
    this.linkOpen.set(true);
    queueMicrotask(() => this.linkInput()?.nativeElement.focus());
  }

  protected applyLink(): void {
    const quill = this.quill;
    const range = this.linkRange;
    const url = normalizeLink(this.linkUrl());
    if (!quill || !range) return;
    if (!url) {
      this.linkInvalid.set(true);
      return;
    }
    if (range.length === 0) {
      // nothing selected: the address itself becomes the link text
      quill.insertText(range.index, url, { link: url }, "user");
      quill.setSelection(range.index + url.length, 0);
    } else {
      quill.formatText(range.index, range.length, "link", url, "user");
      quill.setSelection(range.index + range.length, 0);
    }
    this.closeLink();
  }

  protected removeLink(): void {
    const quill = this.quill;
    const range = this.linkRange;
    if (!quill || !range) return;
    let { index, length } = range;
    if (length === 0) {
      // the cursor is inside a link: remove the whole link
      const [leaf] = quill.getLeaf(index);
      const parent = leaf?.parent as
        { statics?: { blotName?: string }; length(): number } | undefined;
      if (parent?.statics?.blotName === "link") {
        index = quill.getIndex(parent as never);
        length = parent.length();
      }
    }
    quill.formatText(index, length, "link", false, "user");
    this.closeLink();
  }

  protected closeLink(): void {
    this.linkOpen.set(false);
    this.linkRange = null;
    this.quill?.focus();
  }

  protected onLinkInput(value: string): void {
    this.linkUrl.set(value);
    this.linkInvalid.set(false);
  }
}
