import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { beforeEach, describe, expect, it } from "vitest";

import { DataTableComponent } from "./data-table.component";

interface Row {
  id: number;
  status: string;
}

@Component({
  standalone: true,
  imports: [DataTableComponent],
  template: `<app-data-table [data]="rows()" [totalRecords]="rows().length" />`,
})
class Host {
  rows = signal<Row[]>([]);
}

describe("DataTableComponent live-change highlight", () => {
  let fixture: ComponentFixture<Host>;
  const flashed = () =>
    (fixture.nativeElement as HTMLElement).querySelectorAll(".dt__row--flash").length;
  const set = (rows: Row[]) => {
    fixture.componentInstance.rows.set(rows);
    fixture.detectChanges();
  };
  const ids = (from: number, to: number, status = "open"): Row[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, status }));

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Host, TranslateModule.forRoot()] });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  it("does not highlight the first load", () => {
    set(ids(1, 10));
    expect(flashed()).toBe(0);
  });

  it("highlights a row whose content changed", () => {
    set(ids(1, 10));
    set(ids(1, 10).map((r) => (r.id === 4 ? { ...r, status: "done" } : r)));
    expect(flashed()).toBe(1);
  });

  it("highlights a row that just arrived", () => {
    set(ids(1, 10));
    set([{ id: 99, status: "open" }, ...ids(1, 9)]);
    expect(flashed()).toBe(1);
  });

  it("stays quiet on a page change, where no row is shared", () => {
    set(ids(1, 10));
    set(ids(11, 20));
    expect(flashed()).toBe(0);
  });

  it("stays quiet when most rows change at once (a reload, not news)", () => {
    set(ids(1, 10));
    set(ids(1, 10, "done"));
    expect(flashed()).toBe(0);
  });

  it("stays quiet when the same data arrives again", () => {
    set(ids(1, 10));
    set(ids(1, 10));
    expect(flashed()).toBe(0);
  });
});
