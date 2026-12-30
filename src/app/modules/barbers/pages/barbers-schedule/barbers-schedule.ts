import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
  effect,
  untracked,
  viewChild,
} from "@angular/core";
import { BranchesService } from "../../../branches/service/branches.service";
import { BranchWorkingHour } from "../../../branches/model/branch.model";
import { salonWorkingDay } from "../../utils/barber-schedule.util";
import { ActivatedRoute } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import { DrawerComponent } from "@shared/components/drawer/drawer.component";
import { EmptyStateComponent } from "@shared/components/empty-state/empty-state.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import {
  FilterOption,
  FilterSelectComponent,
} from "@shared/components/filter-select/filter-select.component";
import { PageHeaderComponent } from "@shared/components/page-header/page-header.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import {
  StatusBadgeComponent,
  StatusBadgeVariant,
} from "@shared/components/status-badge/status-badge.component";
import { localizedName } from "@shared/utils/localized-name.util";
import { formatSalonDate } from "@shared/utils/salon-date.util";
import { BarberSchedulePanel } from "../../components/barber-schedule-panel/barber-schedule-panel";
import { BarberDayStatus, BarberScheduleRow } from "../../model/barber.model";
import { BarberScheduleService } from "../../service/barber-schedule.service";
import { formatMinutes, toMinutes } from "../../utils/barber-schedule.util";

const STATUS: Record<BarberDayStatus, { key: string; variant: StatusBadgeVariant }> = {
  [BarberDayStatus.Working]: { key: "BARBERS.SCHEDULE.STATUS_WORKING", variant: "success" },
  [BarberDayStatus.DayOff]: { key: "BARBERS.SCHEDULE.STATUS_DAY_OFF", variant: "neutral" },
  [BarberDayStatus.OnLeave]: { key: "BARBERS.SCHEDULE.STATUS_ON_LEAVE", variant: "warning" },
};

/**
 * Who works today in ONE branch, and when. Tapping a barber opens their week and leave.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-barbers-schedule",
  imports: [
    TranslateModule,
    PageHeaderComponent,
    FilterSelectComponent,
    AvatarComponent,
    StatusBadgeComponent,
    SkeletonComponent,
    EmptyStateComponent,
    FailedStateComponent,
    DrawerComponent,
    BarberSchedulePanel,
  ],
  templateUrl: "./barbers-schedule.html",
  styleUrl: "./barbers-schedule.scss",
})
export class BarbersSchedule implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly schedule = inject(BarberScheduleService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly branchId = this.schedule.branchId;
  protected readonly loading = this.schedule.loading;
  protected readonly hasError = this.schedule.hasError;
  protected readonly skeletons = [1, 2, 3, 4, 5, 6];

  private readonly branchesService = inject(BranchesService);
  /** The branch's hours: after midnight it is still yesterday's working day. */
  private readonly hours = signal<BranchWorkingHour[]>([]);
  private readonly panel = viewChild(BarberSchedulePanel);
  protected readonly drawerDirty = (): boolean => this.panel()?.isDirty() ?? false;

  /** The barber whose panel is open. */
  protected readonly selected = signal<BarberScheduleRow | null>(null);

  protected readonly branchOptions = computed<FilterOption[]>(() =>
    this.schedule.branches().map((b) => ({
      value: String(b.id),
      label: localizedName(b, this.language.currentLang()),
    })),
  );

  protected readonly noBranches = computed(
    () =>
      !this.schedule.branchesLoading() &&
      this.schedule.branches().length === 0 &&
      this.branchId() === null,
  );

  protected readonly showSkeleton = computed(
    () =>
      this.schedule.branchesLoading() ||
      (this.loading() && !this.schedule.rows().length && !this.hasError()),
  );

  protected readonly dateLabel = computed(() =>
    formatSalonDate(salonWorkingDay(this.hours()), this.language.currentLang()),
  );

  constructor() {
    effect((onCleanup) => {
      const id = this.branchId();
      this.hours.set([]);
      if (id === null) return;
      const sub = untracked(() => this.branchesService.getBranch(id)).subscribe((branch) =>
        this.hours.set(branch?.workingHours ?? []),
      );
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected readonly cards = computed(() => {
    const lang = this.language.currentLang();
    const time = (at: string): string => formatMinutes(toMinutes(at.slice(11, 16)), lang);
    return this.schedule.rows().map((row) => ({
      row,
      status: STATUS[row.status],
      windows: row.windows.map((w) => `${time(w.startAt)} – ${time(w.endAt)}`),
      upcoming: row.upcomingBookingsCount
        ? this.translate.instant(
            row.upcomingBookingsCount === 1
              ? "BARBERS.SCHEDULE.UPCOMING_ONE"
              : "BARBERS.SCHEDULE.UPCOMING_MANY",
            { count: row.upcomingBookingsCount },
          )
        : null,
    }));
  });

  ngOnInit(): void {
    const branchId = Number(this.route.snapshot.queryParamMap.get("branchId"));
    this.schedule.initialize(Number.isInteger(branchId) && branchId > 0 ? branchId : undefined);
  }

  @HostListener("document:visibilitychange")
  protected onVisible(): void {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    this.schedule.load();
  }

  protected onBranch(value: string): void {
    if (value !== "") this.schedule.selectBranch(Number(value));
  }

  protected reload(): void {
    this.schedule.load();
  }
}
