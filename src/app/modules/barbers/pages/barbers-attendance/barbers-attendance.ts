import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { localDigits } from "@core/i18n/localized-digits.parser";
import { ActivatedRoute } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { PERMISSIONS } from "@core/auth/permissions";
import { LanguageService } from "@core/services/language.service";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import {
  FilterOption,
  FilterSelectComponent,
} from "@shared/components/filter-select/filter-select.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { StatusBadgeComponent } from "@shared/components/status-badge/status-badge.component";
import { TabItem, TabsComponent } from "@shared/components/tabs/tabs.component";
import { FocusTrapDirective } from "@shared/directives/focus-trap.directive";
import { AuthService } from "../../../auth/service/auth.service";
import { cairoToday } from "@shared/utils/salon-date.util";
import { BarberAttendanceRow } from "../../model/barber.model";
import { BarberAttendanceService } from "../../service/barber-attendance.service";
import { formatAttendanceDate } from "../../utils/barber-attendance-date.util";
import { localizedName } from "@shared/utils/localized-name.util";
import { AttendanceFilter } from "../../model/barber-view.model";

/** Skeleton cards shown while the first sheet loads. */
const SKELETON_ROWS = [1, 2, 3, 4, 5, 6];
const FILTERS: readonly AttendanceFilter[] = ["all", "present", "absent"];

/**
 * Barber attendance — today's sheet (Cairo date) for ONE branch (the first by default).
 *
 * Each barber is a card with Present / Absent buttons that save immediately (no "Save" button): the
 * service sends a single-item PUT and reloads the sheet. A present barber with upcoming bookings
 * can't be marked absent, so that button is disabled and the card says why. There is no success
 * toast — the pressed button is the feedback, and a polite live region tells screen-reader users
 * what was saved. A short guide explains the screen, a summary shows how many are in, and tabs
 * (All / Present / Absent) filter the cards.
 *
 * The date is the sheet's own date; when the tab regains focus the service reloads the sheet if the
 * Cairo day changed while the page was open.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-barbers-attendance",
  standalone: true,
  imports: [
    TranslateModule,
    PageHeaderComponent,
    FilterSelectComponent,
    AvatarComponent,
    TabsComponent,
    StatusBadgeComponent,
    SkeletonComponent,
    EmptyStateComponent,
    FailedStateComponent,
    FocusTrapDirective,
  ],
  templateUrl: "./barbers-attendance.html",
  styleUrl: "./barbers-attendance.scss",
})
export class BarbersAttendance implements OnInit {
  protected readonly digits = localDigits;
  private readonly route = inject(ActivatedRoute);
  private readonly attendance = inject(BarberAttendanceService);
  private readonly auth = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly rows = this.attendance.rows;
  protected readonly branchId = this.attendance.branchId;
  protected readonly loading = this.attendance.loading;
  protected readonly branchesLoading = this.attendance.branchesLoading;
  protected readonly hasError = this.attendance.hasError;
  protected readonly pendingIds = this.attendance.pendingIds;
  protected readonly presentCount = this.attendance.presentCount;
  protected readonly totalCount = this.attendance.totalCount;

  protected readonly skeletons = SKELETON_ROWS;

  /** Read lazily (computed), never in a field initializer — the route guard stays the real boundary. */
  protected readonly canMark = computed(() =>
    this.auth.hasPermission(PERMISSIONS.Barber.Attendance),
  );

  /** No "all branches" option: a sheet belongs to exactly one branch. */
  protected readonly branchOptions = computed<FilterOption[]>(() =>
    this.attendance.branches().map((b) => ({
      value: String(b.id),
      label: localizedName(b, this.language.currentLang()),
    })),
  );

  /** Branches finished loading and there is none: nothing to select, nothing to mark. */
  protected readonly noBranches = computed(
    () =>
      !this.attendance.branchesLoading() &&
      this.attendance.branches().length === 0 &&
      this.branchId() === null,
  );

  /** The sheet's own date, so the heading stays true until the next reload replaces it. */
  protected readonly dateLabel = computed(() =>
    formatAttendanceDate(this.attendance.sheetDate() ?? cairoToday(), this.language.currentLang()),
  );

  /** First load of a branch's sheet: nothing to show yet. Later reloads keep the rows in place. */
  protected readonly showSkeleton = computed(
    () => this.branchesLoading() || (this.loading() && !this.rows().length && !this.hasError()),
  );

  // ── Summary + tabs ───────────────────────────────────
  protected readonly filter = signal<AttendanceFilter>("all");
  protected readonly percent = computed(() =>
    this.totalCount() ? Math.round((this.presentCount() / this.totalCount()) * 100) : 0,
  );

  protected readonly tabs = computed<TabItem[]>(() => {
    this.language.currentLang();
    const present = this.presentCount();
    const total = this.totalCount();
    const counts: Record<AttendanceFilter, number> = {
      all: total,
      present,
      absent: total - present,
    };
    return FILTERS.map((value) => ({
      value,
      label: this.translate.instant(`BARBERS.ATTENDANCE.TABS.${value.toUpperCase()}`),
      count: counts[value],
    }));
  });

  protected readonly visibleRows = computed(() => {
    const filter = this.filter();
    return filter === "all"
      ? this.rows()
      : this.rows().filter((r) => r.isPresent === (filter === "present"));
  });

  /** What the last save did, for the polite live region (the page shows no toast). */
  protected readonly announcement = signal("");

  /** The "how this screen works" guide, shown as a popup instead of taking page space inline. */
  protected readonly guideOpen = signal(false);

  protected onGuideBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.guideOpen.set(false);
  }

  ngOnInit(): void {
    const branchId = Number(this.route.snapshot.queryParamMap.get("branchId"));
    this.attendance.initialize(Number.isInteger(branchId) && branchId > 0 ? branchId : undefined);
  }

  // The sheet is for one Cairo day: check on every return to the tab (cheap, a no-op on the same day).
  @HostListener("window:focus")
  @HostListener("document:visibilitychange")
  protected onTabFocus(): void {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    this.attendance.refreshIfDayChanged();
  }

  protected onFilter(value: string): void {
    if (FILTERS.includes(value as AttendanceFilter)) this.filter.set(value as AttendanceFilter);
  }

  protected onBranch(value: string): void {
    if (value === "") return;
    this.announcement.set("");
    this.filter.set("all");
    this.attendance.selectBranch(Number(value));
  }

  protected reload(): void {
    this.attendance.load();
  }

  protected isPending(row: BarberAttendanceRow): boolean {
    return this.pendingIds().has(row.barberId);
  }

  /** A present barber with upcoming bookings can't be marked absent (the API would answer 409). */
  protected isLocked(row: BarberAttendanceRow): boolean {
    return row.isPresent && row.upcomingBookingsCount > 0;
  }

  /** Accessible name of a Present / Absent button ("Mark Ahmed present"). */
  protected markLabel(row: BarberAttendanceRow, present: boolean): string {
    return this.translate.instant(
      present ? "BARBERS.ATTENDANCE.MARK_PRESENT" : "BARBERS.ATTENDANCE.MARK_ABSENT",
      { name: row.fullName },
    );
  }

  /** Pressing the state the barber is already in does nothing. */
  protected setStatus(row: BarberAttendanceRow, isPresent: boolean): void {
    if (row.isPresent === isPresent) return;
    this.toggle(row, isPresent);
  }

  protected toggle(row: BarberAttendanceRow, isPresent: boolean): void {
    if (!this.canMark()) return;

    this.attendance.setPresent(row, isPresent).subscribe((ok) => {
      if (!ok) return;
      this.announcement.set(
        this.translate.instant(
          isPresent ? "BARBERS.ATTENDANCE.ANNOUNCE_PRESENT" : "BARBERS.ATTENDANCE.ANNOUNCE_ABSENT",
          { name: row.fullName },
        ),
      );
    });
  }
}
