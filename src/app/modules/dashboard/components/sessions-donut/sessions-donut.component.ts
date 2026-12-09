import { NgTemplateOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { Params, RouterLink } from "@angular/router";
import { TranslateModule } from "@ngx-translate/core";

export interface DonutSegment {
  key: "done" | "inSession" | "left" | "missed";
  label: string;
  count: number;
  /** Already formatted (language digits). */
  countText: string;
  /** Already formatted share of the total, e.g. "42.9%" — empty when there is no total. */
  shareText: string;
  /** The page that lists these sessions, when one can (with the filters that select them). */
  link: { path: string; query: Params } | null;
}

interface Arc {
  key: DonutSegment["key"];
  dash: string;
  offset: number;
}

/**
 * The sessions donut: arcs for the segments it is given, the total in the middle, a legend beside
 * it. The arcs are sized by the segments' own counts; a segment of 0 draws nothing.
 */
@Component({
  selector: "app-sessions-donut",
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, TranslateModule],
  templateUrl: "./sessions-donut.component.html",
  styleUrl: "./sessions-donut.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionsDonutComponent {
  readonly segments = input.required<DonutSegment[]>();
  /** Already formatted total for the middle of the ring. */
  readonly totalText = input.required<string>();

  // One ring of circumference 100 (r = 100 / 2π), so dash lengths are plain percentages.
  protected readonly radius = 100 / (2 * Math.PI);

  protected readonly arcs = computed<Arc[]>(() => {
    const segments = this.segments();
    const sum = segments.reduce((n, s) => n + s.count, 0);
    if (sum <= 0) return [];

    let offset = 0;
    return segments
      .filter((s) => s.count > 0)
      .map((s) => {
        const length = (s.count / sum) * 100;
        const arc: Arc = { key: s.key, dash: `${length} ${100 - length}`, offset: -offset };
        offset += length;
        return arc;
      });
  });
}
