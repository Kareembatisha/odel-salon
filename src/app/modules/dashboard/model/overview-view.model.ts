import { Params } from "@angular/router";
import { StatusBadgeVariant } from "@shared/components/status-badge/status-badge.component";
import { count } from "@shared/utils/format.util";

export interface Bar {
  hour: string;
  value: string;
  /** Column height, % of the busiest hour. */
  height: number;
  state: "past" | "current" | "upcoming";
  title: string;
}

/** A link into another page, with the filters that make it show what the figure counts. */
export interface Link {
  path: string;
  query: Params;
}

export interface TypeTag {
  label: string;
  variant: StatusBadgeVariant;
}

export interface AttentionItem {
  id: string;
  icon: string;
  tone: "danger" | "warning" | "info" | "neutral";
  title: string;
  sub: string;
  count: number;
  link: Link | null;
}

export interface SessionVm {
  id: number;
  number: string;
  customer: string;
  items: string;
  tag: TypeTag | null;
  started: string;
  ends: string;
  address: string | null;
  link: Link | null;
}

export interface NextVm {
  id: number;
  number: string;
  customer: string;
  items: string;
  tag: TypeTag | null;
  time: string;
  price: string;
  address: string | null;
  isLate: boolean;
  canStart: boolean;
  /** "Ready to start", when it opens, or "Not ready". */
  readiness: string;
  link: Link | null;
}

export interface BoardRow {
  id: number;
  name: string;
  /** `null` for a barber the response only mentions on a booking (no status to show). */
  status: { label: string; variant: StatusBadgeVariant } | null;
  sessions: SessionVm[];
  upcoming: NextVm[];
}

export interface Segment {
  key: "done" | "inSession" | "left" | "missed";
  label: string;
  count: number;
  countText: string;
  /** Share of the bar, in percent. */
  width: number;
  link: Link | null;
}
