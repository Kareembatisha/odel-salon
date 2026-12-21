import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  TemplateRef,
  computed,
  contentChild,
  contentChildren,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from "@angular/core";
import { localDigits } from "@core/i18n/localized-digits.parser";
import { NgTemplateOutlet } from "@angular/common";
import { TranslateModule } from "@ngx-translate/core";

import { SkeletonComponent } from "../skeleton/skeleton.component";
import { EmptyStateComponent } from "../empty-state/empty-state.component";

/**
 * Declares one column. The template receives the row as `let-row`.
 *
 *   <app-data-table [data]="rows()" ...>
 *     <ng-template odlCol="name" label="Branch" width="2fr" let-row>{{ row.name }}</ng-template>
 *     <ng-template odlCol="actions" label="" align="end" width="96px" let-row>…</ng-template>
 *   </app-data-table>
 */
@Directive({ selector: "ng-template[odlCol]", standalone: true })
export class DataTableColumnDirective {
  readonly key = input.required<string>({ alias: "odlCol" });
  /** Already-translated header text. */
  readonly label = input<string>("");
  /** Any CSS width: "2fr", "120px", "20%". Defaults to equal share. */
  readonly width = input<string>("1fr");
  readonly align = input<"start" | "center" | "end">("start");
  /** Lets the header be clicked to sort. The table only tracks which column/direction is active
   * — the host owns `data` and sorts it, same as it owns pagination. */
  readonly sortable = input<boolean>(false);
  readonly template =
    inject<TemplateRef<{ $implicit: unknown; row: unknown; index: number }>>(TemplateRef);
}

export type SortDirection = "asc" | "desc";

/** Context handed to a `let-row` mobile-card template: the row, plus this table's selection state for it. */
export interface DataTableCardContext<T> {
  $implicit: T;
  row: T;
  index: number;
  selected: boolean;
  locked: boolean;
  toggleSelected: () => void;
}

/**
 * Optional narrow-viewport layout for a row. When supplied, it replaces the
 * <table> below `styles/_spacing.scss`'s `$bp-md` (768px) — same data, same
 * selection, same pagination, laid out as a card instead of table cells.
 *
 *   <ng-template odlCard let-row let-selected="selected" let-toggleSelected="toggleSelected">…</ng-template>
 */
@Directive({ selector: "ng-template[odlCard]", standalone: true })
export class DataTableCardDirective<T> {
  readonly template = inject<TemplateRef<DataTableCardContext<T>>>(TemplateRef);
}

/**
 * DataTable — the list surface of the design system: real <table> semantics,
 * sticky header, row hover, skeleton loading, empty state and pagination.
 * Pagination is server-driven: parent owns `page` and listens to `pageChange`.
 */
@Component({
  selector: "app-data-table",
  standalone: true,
  imports: [NgTemplateOutlet, TranslateModule, SkeletonComponent, EmptyStateComponent],
  host: { "[class.dt-host--has-cards]": "!!cardTemplate()" },
  templateUrl: "./data-table.component.html",
  styleUrl: "./data-table.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTableComponent<T extends { id: string | number }> {
  /** A number in the digits of the current language. */
  protected digits(value: number): string {
    return localDigits(value);
  }

  data = input<T[]>([]);
  totalRecords = input<number>(0);
  /** False for a short fixed list that has nothing to page. */
  footer = input<boolean>(true);
  page = input<number>(1);
  pageSize = input<number>(10);
  loading = input<boolean>(false);
  emptyTitle = input<string>("");
  emptyDescription = input<string>("");
  emptyIcon = input<string>("pi pi-inbox");
  /** Accessible table name. */
  caption = input<string>("");
  /**
   * Below this, the table scrolls horizontally instead of squeezing every column. Raise it for a
   * table with many columns, so a mid-size laptop gets a scrollbar rather than unreadable text.
   */
  minWidth = input<string>("720px");

  /** Adds a checkbox column. Selected row ids are two-way bound with [(selection)]. */
  selectable = input<boolean>(false);
  selection = model<Array<string | number>>([]);
  /** Ids that can't be selected (e.g. the signed-in user's own row). */
  lockedIds = input<ReadonlyArray<string | number>>([]);
  selectAllLabel = input<string>("Select all");
  selectRowLabel = input<string>("Select row");

  /**
   * The host opens something when a row is clicked (`(rowClick)`): the row gets a pointer cursor, a
   * clear hover, and becomes reachable by keyboard (Enter / Space). Leave it off for read-only tables.
   */
  clickable = input<boolean>(false);

  /** The sorted column's key, and its direction; `null` key = no column sorted. */
  sortKey = input<string | null>(null);
  sortDirection = input<SortDirection>("asc");

  pageChange = output<number>();
  rowClick = output<T>();
  sortChange = output<{ key: string; direction: SortDirection }>();

  /** Rows to wash with the gold highlight right now (they just arrived or changed). */
  protected readonly flashIds = signal<ReadonlySet<string | number>>(new Set());
  private previous: Map<string | number, string> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const rows = this.data();
      untracked(() => this.markLiveChanges(rows));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.flashTimer !== null) clearTimeout(this.flashTimer);
    });
  }

  /**
   * A row that appears or changes while the rest of the list stays put (a booking created, a status
   * approved) is washed with a gold highlight, so the eye finds what just happened. A page change, a
   * filter or a sort shares no (or no changed) rows with the previous list, so nothing is flagged there.
   */
  private markLiveChanges(rows: T[]): void {
    const next = new Map<string | number, string>();
    for (const row of rows) next.set(row.id, snapshot(row));
    const before = this.previous;
    this.previous = next;
    if (!before || before.size === 0 || next.size === 0) return;

    let shared = 0;
    const flagged = new Set<string | number>();
    for (const [id, value] of next) {
      const old = before.get(id);
      if (old === undefined) flagged.add(id);
      else {
        shared++;
        if (old !== value) flagged.add(id);
      }
    }
    // Needs some continuity with the old list, and only a few rows: otherwise it is a reload, not news.
    if (
      shared === 0 ||
      flagged.size === 0 ||
      flagged.size > Math.max(3, Math.ceil(next.size * 0.3))
    )
      return;

    this.flashIds.set(flagged);
    if (this.flashTimer !== null) clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      this.flashTimer = null;
      this.flashIds.set(new Set());
    }, 1600);
  }

  protected columns = contentChildren(DataTableColumnDirective);
  /** Optional narrow-viewport card template supplied by the host (see DataTableCardDirective). */
  protected cardTemplate = contentChild(DataTableCardDirective);

  protected totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalRecords() / this.pageSize())),
  );
  protected rangeStart = computed(() =>
    this.totalRecords() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1,
  );
  protected rangeEnd = computed(() => Math.min(this.page() * this.pageSize(), this.totalRecords()));
  protected skeletonRows = computed(() =>
    Array.from({ length: Math.min(this.pageSize(), 6) }, (_, i) => i),
  );

  protected visiblePages = computed(() => {
    const total = this.totalPages();
    const current = this.page();
    const max = 5;
    let start = Math.max(1, current - Math.floor(max / 2));
    const end = Math.min(total, start + max - 1);
    start = Math.max(1, end - max + 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  protected cardContext(row: T, index: number): DataTableCardContext<T> {
    return {
      $implicit: row,
      row,
      index,
      selected: this.selection().includes(row.id),
      locked: this.lockedIds().includes(row.id),
      toggleSelected: () => this.toggleRow(row.id),
    };
  }

  protected selectableIds = computed(() =>
    this.data()
      .map((r) => r.id)
      .filter((id) => !this.lockedIds().includes(id)),
  );
  protected allSelected = computed(
    () =>
      this.selectableIds().length > 0 &&
      this.selectableIds().every((id) => this.selection().includes(id)),
  );
  protected someSelected = computed(
    () => !this.allSelected() && this.selectableIds().some((id) => this.selection().includes(id)),
  );

  protected toggleAll(): void {
    this.selection.set(this.allSelected() ? [] : [...this.selectableIds()]);
  }

  protected toggleRow(id: string | number): void {
    this.selection.update((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  /** Enter / Space on a focused row opens it — but never when the key was meant for a control inside it. */
  protected onRowKey(event: KeyboardEvent, row: T): void {
    if (!this.clickable() || event.target !== event.currentTarget) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.rowClick.emit(row);
  }

  protected goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.page()) return;
    this.pageChange.emit(page);
  }

  /** Clicking the active column flips direction; a new column starts ascending. */
  protected toggleSort(key: string): void {
    const direction: SortDirection =
      this.sortKey() === key && this.sortDirection() === "asc" ? "desc" : "asc";
    this.sortChange.emit({ key, direction });
  }
}

/** A comparable fingerprint of a row; "" when it can't be serialised (then it never counts as changed). */
function snapshot(row: unknown): string {
  try {
    return JSON.stringify(row) ?? "";
  } catch {
    return "";
  }
}
