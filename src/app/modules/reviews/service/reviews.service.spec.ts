import { TestBed } from "@angular/core/testing";
import { Observable, firstValueFrom, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { BARBER_REPOSITORY } from "../../barbers/repository/barber.repository";
import { ReviewListItem, ReviewTab, ReviewsQuery } from "../model/review.model";
import { REVIEW_REPOSITORY } from "../repository/review.repository";
import { ReviewsService } from "./reviews.service";

const review = (id: number, over: Partial<ReviewListItem> = {}): ReviewListItem => ({
  id,
  bookingId: 100 + id,
  bookingNumber: `OD-${id}`,
  customerId: 5,
  customerName: "Tamer Saeed",
  barberId: 4,
  barberName: "Karim",
  branchId: 1,
  branchNameAr: "ن",
  branchNameEn: "Nasr City",
  items: [],
  barberRating: 5,
  branchRating: 5,
  isLowRating: false,
  comment: null,
  createdAt: "2026-10-18T12:20:00Z",
  isHidden: false,
  hiddenAt: null,
  hiddenByName: null,
  hideNote: null,
  openReportsCount: 0,
  reports: [],
  ...over,
});

const ok = <T>(data: T, over: Partial<ApiResponse<T>> = {}): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
  ...over,
});

describe("ReviewsService", () => {
  let service: ReviewsService;
  let queries: ReviewsQuery[];
  let respond: () => Observable<ApiResponse<ReviewListItem[]>>;
  let repo: Record<string, ReturnType<typeof vi.fn> | ((...a: never[]) => unknown)>;
  let barberQueries: Array<{ branchId?: number }>;
  let success: ReturnType<typeof vi.fn>;

  const meta = {
    currentPage: 1,
    pageSize: 10,
    totalPages: 1,
    totalCount: 2,
    hasPreviousPage: false,
    hasNextPage: false,
    additionalData: { allCount: 2, visibleCount: 1, hiddenCount: 1, reportedCount: 0 },
  };

  beforeEach(() => {
    queries = [];
    barberQueries = [];
    respond = () => of(ok([review(1), review(2)], { meta }));
    success = vi.fn();
    repo = {
      getReviews: (q: ReviewsQuery) => {
        queries.push(q);
        return respond();
      },
      hideReviews: vi.fn(() => of(ok(null))),
      showReviews: vi.fn(() => of(ok(null))),
      dismissReports: vi.fn(() => of(ok(null))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: REVIEW_REPOSITORY, useValue: repo },
        {
          provide: BARBER_REPOSITORY,
          useValue: {
            getBarbers: (q: { branchId?: number }) => {
              barberQueries.push(q);
              return of(ok([{ id: 4, fullName: "Karim" }]));
            },
          },
        },
        { provide: NotificationService, useValue: { success, warning: vi.fn() } },
      ],
    });
    service = TestBed.inject(ReviewsService);
  });

  describe("listing", () => {
    it("opens on All, page 1, with no filters", () => {
      service.initialize();

      expect(queries.at(-1)).toEqual({ tab: ReviewTab.All, pageNumber: 1, pageSize: 10 });
      expect(service.reviews()).toHaveLength(2);
      expect(service.summary()).toEqual({
        allCount: 2,
        visibleCount: 1,
        hiddenCount: 1,
        reportedCount: 0,
      });
      expect(service.loading()).toBe(false);
    });

    it("switches the tab from page 1, and ignores a click on the current tab", () => {
      service.initialize();
      service.setPage(3);

      service.setTab("hidden");
      expect(queries.at(-1)).toMatchObject({ tab: ReviewTab.Hidden, pageNumber: 1 });

      const calls = queries.length;
      service.setTab("hidden");
      expect(queries).toHaveLength(calls);
    });

    it("sends each filter, always from page 1", () => {
      service.initialize();
      service.setPage(2);

      service.setSearch("  tamer ");
      expect(queries.at(-1)).toMatchObject({ search: "tamer", pageNumber: 1 });
      service.setStars(2);
      service.setLowRatingOnly(true);

      expect(queries.at(-1)).toMatchObject({
        search: "tamer",
        stars: 2,
        lowRatingOnly: true,
        pageNumber: 1,
      });
      expect(service.isFiltered()).toBe(true);
    });

    it("turns low-only off by sending nothing, and an empty search clears it", () => {
      service.initialize();
      service.setLowRatingOnly(true);
      service.setSearch("x");

      service.setLowRatingOnly(false);
      service.setSearch("");

      expect(queries.at(-1)?.lowRatingOnly).toBeUndefined();
      expect(queries.at(-1)?.search).toBeUndefined();
      expect(service.isFiltered()).toBe(false);
    });

    it("loads the barbers of the picked branch, and drops the barber filter when the branch changes", () => {
      service.initialize();

      service.setBranch(1);
      expect(barberQueries.at(-1)).toMatchObject({ branchId: 1 });
      expect(service.barbers()).toEqual([{ id: 4, fullName: "Karim" }]);

      service.setBarber(4);
      expect(queries.at(-1)).toMatchObject({ branchId: 1, barberId: 4 });

      service.setBranch(2);
      expect(queries.at(-1)?.barberId).toBeUndefined();

      service.setBranch(undefined);
      expect(service.barbers()).toEqual([]);
      expect(queries.at(-1)?.branchId).toBeUndefined();
    });

    it("clearFilters turns every filter off but keeps the tab", () => {
      service.initialize();
      service.setTab("visible");
      service.setBranch(1);
      service.setStars(3);

      service.clearFilters();

      expect(queries.at(-1)).toEqual({ tab: ReviewTab.Visible, pageNumber: 1, pageSize: 10 });
      expect(service.barbers()).toEqual([]);
    });

    it("keeps the rows and flags the error when a later load fails", () => {
      service.initialize();
      respond = () => throwError(() => new Error("down"));

      service.load();

      expect(service.hasError()).toBe(true);
      expect(service.reviews()).toHaveLength(2);
      expect(service.loading()).toBe(false);
    });

    it("initialize forgets an earlier visit", () => {
      service.initialize();
      service.setTab("hidden");
      service.setStars(1);

      service.initialize();

      expect(service.tab()).toBe("all");
      expect(queries.at(-1)).toEqual({ tab: ReviewTab.All, pageNumber: 1, pageSize: 10 });
    });
  });

  describe("mutations", () => {
    it("hides with the trimmed note, toasts and reloads", async () => {
      service.initialize();
      const calls = queries.length;

      expect(await firstValueFrom(service.hide([37, 38], "  Offensive  "))).toBe(true);

      expect(repo["hideReviews"]).toHaveBeenCalledWith({ ids: [37, 38], note: "Offensive" });
      expect(success).toHaveBeenCalledWith("REVIEWS.HIDDEN");
      expect(queries.length).toBe(calls + 1);
    });

    it("sends no note key when there is no note", async () => {
      await firstValueFrom(service.hide([1], "   "));
      await firstValueFrom(service.hide([1]));

      expect(repo["hideReviews"]).toHaveBeenNthCalledWith(1, { ids: [1] });
      expect(repo["hideReviews"]).toHaveBeenNthCalledWith(2, { ids: [1] });
    });

    it("shows reviews, toasts and reloads", async () => {
      service.initialize();
      const calls = queries.length;

      expect(await firstValueFrom(service.show([37]))).toBe(true);

      expect(repo["showReviews"]).toHaveBeenCalledWith({ ids: [37] });
      expect(success).toHaveBeenCalledWith("REVIEWS.SHOWN");
      expect(queries.length).toBe(calls + 1);
    });

    it("turns a failure (or a status:false body) into false, with no toast and no reload", async () => {
      service.initialize();
      const calls = queries.length;

      (repo["hideReviews"] as ReturnType<typeof vi.fn>).mockReturnValue(
        throwError(() => new Error("404")),
      );
      expect(await firstValueFrom(service.hide([1]))).toBe(false);

      (repo["showReviews"] as ReturnType<typeof vi.fn>).mockReturnValue(
        of(ok(null, { status: false })),
      );
      expect(await firstValueFrom(service.show([1]))).toBe(false);

      expect(success).not.toHaveBeenCalled();
      expect(queries).toHaveLength(calls);
      expect(service.saving()).toBe(false);
    });
  });
});
