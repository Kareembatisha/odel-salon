import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { Observable, Subject, of, throwError } from "rxjs";
import { afterEach, describe, expect, it } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../../auth/service/auth.service";
import { BARBER_REPOSITORY } from "../../../barbers/repository/barber.repository";
import { BranchListItem } from "../../../branches/model/branch.model";
import { BRANCH_REPOSITORY } from "../../../branches/repository/branch.repository";
import {
  DismissReviewReportsRequest,
  HideReviewsRequest,
  ReviewListItem,
  ReviewReportReason,
  ReviewTab,
  ReviewsQuery,
  ShowReviewsRequest,
} from "../../model/review.model";
import { REVIEW_REPOSITORY } from "../../repository/review.repository";
import { ReviewsList } from "./reviews-list";

const VIEW = ["Review.View"];
const EDIT = ["Review.View", "Review.Edit"];

function review(id: number, over: Partial<ReviewListItem> = {}): ReviewListItem {
  return {
    id,
    bookingId: 1200 + id,
    bookingNumber: `OD-00${1200 + id}`,
    customerId: 500 + id,
    customerName: `Customer ${id}`,
    barberId: 4,
    barberName: "Karim",
    branchId: 1,
    branchNameAr: "مدينة نصر",
    branchNameEn: "Nasr City",
    items: [
      { nameAr: "قص", nameEn: "Haircut" },
      { nameAr: "ذقن", nameEn: "Beard trim" },
    ],
    barberRating: 5,
    branchRating: 4,
    isLowRating: false,
    comment: `Comment ${id}`,
    createdAt: "2026-10-18T12:20:00Z",
    isHidden: false,
    hiddenAt: null,
    hiddenByName: null,
    hideNote: null,
    openReportsCount: 0,
    reports: [],
    ...over,
  };
}

const hidden = (id: number) =>
  review(id, {
    isHidden: true,
    isLowRating: true,
    barberRating: 1,
    branchRating: 2,
    hiddenAt: "2026-10-16T18:30:00Z",
    hiddenByName: "Mona Samir",
    hideNote: "Offensive language",
  });

const reported = (id: number) =>
  review(id, {
    openReportsCount: 1,
    reports: [
      {
        id: 900 + id,
        customerId: 85,
        customerName: "Youssef Ali",
        reason: ReviewReportReason.Offensive,
        note: "Insulting words",
        createdAt: "2026-10-19T09:12:00",
        resolvedAt: null,
        resolvedByName: null,
      },
    ],
  });

function branch(id: number): BranchListItem {
  return {
    id,
    nameAr: `فرع ${id}`,
    nameEn: `Branch ${id}`,
    address: "x",
    phone: "+201001102194",
    allowsRegular: true,
    allowsVip: true,
    allowsHome: false,
    isVisible: true,
    barbersCount: 1,
    regularChairsCount: 1,
    vipChairsCount: 1,
  };
}

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

function response(
  items: ReviewListItem[],
  totalCount = items.length,
): ApiResponse<ReviewListItem[]> {
  return {
    ...ok(items),
    meta: {
      currentPage: 1,
      pageSize: 10,
      totalPages: Math.max(1, Math.ceil(totalCount / 10)),
      totalCount,
      hasPreviousPage: false,
      hasNextPage: totalCount > 10,
      additionalData: { allCount: 5, visibleCount: 3, hiddenCount: 2, reportedCount: 1 },
    },
  };
}

class FakeReviewRepository {
  calls: ReviewsQuery[] = [];
  pending: Array<Subject<ApiResponse<ReviewListItem[]>>> = [];
  hidden: HideReviewsRequest[] = [];
  shown: ShowReviewsRequest[] = [];
  dismissed: DismissReviewReportsRequest[] = [];
  next: () => Observable<ApiResponse<null>> = () => of(ok(null));

  getReviews(q: ReviewsQuery) {
    this.calls.push(q);
    const s = new Subject<ApiResponse<ReviewListItem[]>>();
    this.pending.push(s);
    return s;
  }
  hideReviews(p: HideReviewsRequest) {
    this.hidden.push(p);
    return this.next();
  }
  showReviews(p: ShowReviewsRequest) {
    this.shown.push(p);
    return this.next();
  }
  dismissReports(p: DismissReviewReportsRequest) {
    this.dismissed.push(p);
    return this.next();
  }
  resolve(res: ApiResponse<ReviewListItem[]>) {
    const last = this.pending[this.pending.length - 1];
    last.next(res);
    last.complete();
  }
}

describe("ReviewsList", () => {
  let repo: FakeReviewRepository;
  let fixture: ComponentFixture<ReviewsList>;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => (el().textContent ?? "").replace(/\s+/g, " ");
  const cards = () => Array.from(el().querySelectorAll<HTMLElement>("li.review"));
  const tabs = () => Array.from(el().querySelectorAll<HTMLElement>("app-tabs [role=tab]"));
  const select = (index: number) =>
    el().querySelectorAll<HTMLSelectElement>("app-filter-select select")[index];
  const pick = (index: number, value: string) => {
    const s = select(index);
    s.value = value;
    s.dispatchEvent(new Event("change"));
  };
  const cardButton = (card: HTMLElement, icon: string) =>
    card.querySelector<HTMLButtonElement>(`.review__actions button i.${icon}`)?.closest("button") ??
    null;
  const dialog = () => el().querySelector(".dialog");
  const dialogConfirm = () =>
    el().querySelectorAll<HTMLButtonElement>(".dialog__actions button")[1];
  const bulkButton = (icon: string) =>
    el().querySelector<HTMLButtonElement>(`.bulk__actions button i.${icon}`)?.closest("button") ??
    null;
  const check = (card: HTMLElement) =>
    card.querySelector<HTMLInputElement>(".who input[type=checkbox]");

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function setup(perms: string[] = VIEW) {
    repo = new FakeReviewRepository();
    const permissions = new Set(perms);
    TestBed.configureTestingModule({
      imports: [ReviewsList, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: REVIEW_REPOSITORY, useValue: repo },
        {
          provide: BRANCH_REPOSITORY,
          useValue: { getBranches: () => of({ ...ok([branch(1), branch(2)]), meta: null }) },
        },
        {
          provide: BARBER_REPOSITORY,
          useValue: { getBarbers: () => of(ok([{ id: 4, fullName: "Karim" }])) },
        },
        { provide: AuthService, useValue: { hasPermission: (p: string) => permissions.has(p) } },
      ],
    });
    TestBed.inject(TranslateService).use("en");
    fixture = TestBed.createComponent(ReviewsList);
    await settle();
  }

  async function setupWithRows(perms: string[], items: ReviewListItem[] = [review(1), review(2)]) {
    await setup(perms);
    repo.resolve(response(items));
    await settle();
  }

  afterEach(() => localStorage.clear());

  describe("loading and data", () => {
    it("requests page 1 (10 reviews) on the All tab with no filters, with skeletons meanwhile", async () => {
      await setup();

      expect(repo.calls).toEqual([{ tab: ReviewTab.All, pageNumber: 1, pageSize: 10 }]);
      expect(el().querySelectorAll(".sk-card").length).toBeGreaterThan(0);
    });

    it("renders a card per review: customer, booking, ratings, items and comment", async () => {
      await setupWithRows(VIEW, [review(1)]);
      const card = text();

      expect(card).toContain("Customer 1");
      expect(card).toContain("OD-001201");
      expect(card).toContain("Karim");
      expect(card).toContain("Nasr City");
      expect(card).toContain("5/5");
      expect(card).toContain("4/5");
      // The booked items are one chip each.
      expect(
        Array.from(cards()[0].querySelectorAll(".items__chip")).map((c) => c.textContent?.trim()),
      ).toEqual(["Haircut", "Beard trim"]);
      expect(card).toContain("Comment 1");
      expect(cards()[0].querySelector("[aria-label='REVIEWS.STARS_LABEL']")).not.toBeNull();
    });

    it("says 'stars only' when there is no comment", async () => {
      await setupWithRows(VIEW, [review(1, { comment: null })]);

      expect(text()).toContain("REVIEWS.NO_COMMENT");
    });

    it("flags a low rating, and shows who hid a hidden review, when, and the internal note", async () => {
      await setupWithRows(VIEW, [hidden(2)]);

      expect(text()).toContain("REVIEWS.LOW_RATING");
      expect(cards()[0].classList).toContain("review--hidden");
      expect(cards()[0].querySelector(".review__hidden")?.textContent).toContain(
        "REVIEWS.HIDDEN_BY",
      );
      expect(cards()[0].querySelector(".review__note")?.textContent).toContain(
        "Offensive language",
      );
    });

    it("shows no hidden block on a visible review", async () => {
      await setupWithRows(VIEW, [review(1)]);

      expect(el().querySelector(".review__hidden")).toBeNull();
    });

    it("pages the list: page 2 is offered only when there is more than a page", async () => {
      const pageButton = (n: string) =>
        Array.from(el().querySelectorAll<HTMLButtonElement>("app-pagination button")).find(
          (b) => b.textContent?.trim() === n,
        );

      await setupWithRows(VIEW, [review(1)]);
      expect(pageButton("2")).toBeUndefined();

      TestBed.resetTestingModule();
      await setup(VIEW);
      repo.resolve(response([review(1)], 25));
      await settle();
      expect(pageButton("3")).toBeDefined();

      pageButton("2")!.click();
      await settle();
      expect(repo.calls.at(-1)).toMatchObject({ pageNumber: 2, pageSize: 10 });
    });

    it("shows the empty state, and a different one when a filter or tab hides everything", async () => {
      await setupWithRows(VIEW, []);
      expect(text()).toContain("REVIEWS.EMPTY_TITLE");

      el().querySelector<HTMLButtonElement>(".low-only app-switch button")!.click();
      await settle();
      repo.resolve(response([]));
      await settle();
      expect(text()).toContain("REVIEWS.NO_RESULTS_TITLE");
    });

    it("offers a retry when the first load fails", async () => {
      await setup();
      repo.pending[0].error(new Error("down"));
      await settle();

      expect(el().querySelector("app-failed-state")).not.toBeNull();
    });
  });

  describe("links", () => {
    it("links the customer and the booking only for a user who can view them", async () => {
      await setupWithRows(VIEW, [review(1)]);
      expect(el().querySelector("a.who__name")).toBeNull();
      expect(el().querySelector("a.booking__number")).toBeNull();

      TestBed.resetTestingModule();
      await setupWithRows([...VIEW, "Customer.View", "Booking.View"], [review(1)]);
      expect(el().querySelector("a.who__name")?.getAttribute("href")).toBe("/main/customers/501");
      expect(el().querySelector("a.booking__number")?.getAttribute("href")).toBe(
        "/main/bookings/1201",
      );
    });
  });

  describe("tabs", () => {
    it("shows the four tabs with their counts once the first response is in", async () => {
      await setup();
      expect(tabs().every((t) => !/\d/.test(t.textContent ?? ""))).toBe(true);

      repo.resolve(response([review(1)]));
      await settle();

      expect(tabs().map((t) => t.textContent?.replace(/\s+/g, ""))).toEqual([
        "REVIEWS.TABS.ALL5",
        "REVIEWS.TABS.VISIBLE3",
        "REVIEWS.TABS.HIDDEN2",
        "REVIEWS.TABS.REPORTED1",
      ]);
    });

    it("asks for the hidden reviews when the Hidden tab is picked", async () => {
      await setupWithRows(VIEW);

      tabs()[2].click();
      await settle();

      expect(repo.calls.at(-1)).toEqual({ tab: ReviewTab.Hidden, pageNumber: 1, pageSize: 10 });
    });
  });

  describe("filters", () => {
    it("filters by branch, and only then offers the barber filter", async () => {
      await setupWithRows(VIEW);
      expect(el().querySelectorAll("app-filter-select")).toHaveLength(2); // branch + stars

      pick(0, "1");
      await settle();

      expect(repo.calls.at(-1)).toMatchObject({ branchId: 1, pageNumber: 1 });
      expect(el().querySelectorAll("app-filter-select")).toHaveLength(3);

      pick(1, "4");
      await settle();
      expect(repo.calls.at(-1)).toMatchObject({ branchId: 1, barberId: 4 });
    });

    it("filters by the barber's stars", async () => {
      await setupWithRows(VIEW);

      pick(1, "2");
      await settle();

      expect(repo.calls.at(-1)).toMatchObject({ stars: 2 });
    });

    it("filters to low ratings only", async () => {
      await setupWithRows(VIEW);

      el().querySelector<HTMLButtonElement>(".low-only app-switch button")!.click();
      await settle();

      expect(repo.calls.at(-1)).toMatchObject({ lowRatingOnly: true });
    });

    it("offers Clear filters only while one is on, and it turns them all off", async () => {
      await setupWithRows(VIEW);
      expect(text()).not.toContain("REVIEWS.FILTER.CLEAR");

      pick(1, "2");
      await settle();
      expect(text()).toContain("REVIEWS.FILTER.CLEAR");

      Array.from(el().querySelectorAll<HTMLButtonElement>(".toolbar button"))
        .find((b) => (b.textContent ?? "").includes("REVIEWS.FILTER.CLEAR"))!
        .click();
      await settle();

      expect(repo.calls.at(-1)).toEqual({ tab: ReviewTab.All, pageNumber: 1, pageSize: 10 });
    });
  });

  describe("a failed reload", () => {
    it("says so above the reviews that are still on screen", async () => {
      await setupWithRows(VIEW);
      tabs()[1].click();
      repo.pending.at(-1)!.error(new Error("down"));
      await settle();

      expect(el().querySelector(".stale")).not.toBeNull();
      expect(cards().length).toBeGreaterThan(0);
    });
  });

  describe("permissions", () => {
    it("gives a view-only user no checkbox and no Hide or Show", async () => {
      await setupWithRows(VIEW, [review(1), hidden(2)]);

      expect(check(cards()[0])).toBeNull();
      expect(el().querySelector(".bulk")).toBeNull();
      expect(el().querySelector(".review__actions")).toBeNull();
    });

    it("gives Review.Edit a Hide on a visible review and a Show on a hidden one", async () => {
      await setupWithRows(EDIT, [review(1), hidden(2)]);

      expect(cardButton(cards()[0], "pi-eye-slash")).not.toBeNull();
      expect(cardButton(cards()[0], "pi-eye")).toBeNull();
      expect(cardButton(cards()[1], "pi-eye")).not.toBeNull();
      expect(cardButton(cards()[1], "pi-eye-slash")).toBeNull();
    });
  });

  describe("hide", () => {
    it("asks for an optional note, then hides the review with it and closes", async () => {
      await setupWithRows(EDIT);

      cardButton(cards()[1], "pi-eye-slash")!.click();
      await settle();
      expect(dialog()).not.toBeNull();

      const note = el().querySelector<HTMLTextAreaElement>("textarea")!;
      note.value = "  Offensive language ";
      note.dispatchEvent(new Event("input"));
      dialogConfirm().click();
      await settle();

      expect(repo.hidden).toEqual([{ ids: [2], note: "Offensive language" }]);
      expect(dialog()).toBeNull();
      expect(repo.calls.length).toBeGreaterThan(1);
    });

    it("hides without a note when none is written (no note key is sent)", async () => {
      await setupWithRows(EDIT);

      cardButton(cards()[0], "pi-eye-slash")!.click();
      await settle();
      dialogConfirm().click();
      await settle();

      expect(repo.hidden).toEqual([{ ids: [1] }]);
    });

    it("keeps the dialog open when the hide fails", async () => {
      await setupWithRows(EDIT);
      repo.next = () => throwError(() => new Error("404"));

      cardButton(cards()[0], "pi-eye-slash")!.click();
      await settle();
      dialogConfirm().click();
      await settle();

      expect(dialog()).not.toBeNull();
    });
  });

  describe("show", () => {
    it("shows a hidden review again", async () => {
      await setupWithRows(EDIT, [hidden(2)]);

      cardButton(cards()[0], "pi-eye")!.click();
      await settle();
      expect(repo.shown).toEqual([]); // asks first
      dialogConfirm().click();
      await settle();

      expect(repo.shown).toEqual([{ ids: [2] }]);
    });
  });

  describe("reports", () => {
    const keepButton = (card: HTMLElement) => cardButton(card, "pi-check");
    const confirmKeep = () =>
      Array.from(el().querySelectorAll<HTMLButtonElement>("app-confirm-modal button")).at(-1)!;

    it("asks for the Reported tab, opens the reports there, and has its own empty state", async () => {
      await setupWithRows(EDIT);

      tabs()[3].click();
      await settle();
      expect(repo.calls.at(-1)).toEqual({ tab: ReviewTab.Reported, pageNumber: 1, pageSize: 10 });
      repo.resolve(response([reported(1)]));
      await settle();
      expect(el().querySelector<HTMLDetailsElement>("details.reports")!.open).toBe(true);

      repo.next = () => of(ok(null));
      keepButton(cards()[0])!.click();
      await settle();
      confirmKeep().click();
      await settle();
      repo.resolve(response([]));
      await settle();
      expect(text()).toContain("REVIEWS.REPORTS.EMPTY_TITLE");
    });

    it("lists the reports, folded on the All tab, and reads their UTC times", async () => {
      await setupWithRows(VIEW, [reported(1)]);
      const reports = el().querySelector<HTMLDetailsElement>("details.reports")!;

      expect(reports.open).toBe(false);
      expect(reports.textContent).toContain("Youssef Ali");
      expect(reports.textContent).toContain("REVIEWS.REPORTS.REASON.OFFENSIVE");
      expect(reports.textContent).toContain("Insulting words");
      expect(reports.textContent).toContain("12:12 PM"); // 09:12 UTC in Cairo
      expect(keepButton(cards()[0])).toBeNull(); // view only
    });

    it("keeps a review only after confirming", async () => {
      await setupWithRows(EDIT, [reported(1), review(2)]);
      expect(keepButton(cards()[1])).toBeNull();

      keepButton(cards()[0])!.click();
      await settle();
      expect(repo.dismissed).toEqual([]);
      confirmKeep().click();
      await settle();

      expect(repo.dismissed).toEqual([{ ids: [1] }]);
      expect(dialog()).toBeNull();
    });

    it("offers a bulk Keep on the Reported tab only, for the selected reviews with reports", async () => {
      await setupWithRows(EDIT, [reported(1), review(2), reported(3)]);
      el().querySelector<HTMLInputElement>(".bulk__all input")!.click();
      await settle();
      expect(bulkButton("pi-check")).toBeNull(); // All tab

      tabs()[3].click();
      await settle();
      repo.resolve(response([reported(1), review(2), reported(3)]));
      await settle();

      el().querySelector<HTMLInputElement>(".bulk__all input")!.click();
      await settle();
      bulkButton("pi-check")!.click();
      await settle();
      confirmKeep().click();
      await settle();

      expect(repo.dismissed).toEqual([{ ids: [1, 3] }]);
    });

    it("steps back a page when the last one comes back empty", async () => {
      await setup(EDIT);
      repo.resolve(response([review(1)], 11));
      await settle();
      Array.from(el().querySelectorAll<HTMLButtonElement>("app-pagination button"))
        .find((b) => b.textContent?.trim() === "2")!
        .click();
      await settle();
      repo.resolve(response([], 10));
      await settle();

      expect(repo.calls.at(-1)).toMatchObject({ pageNumber: 1 });
    });
  });

  describe("bulk", () => {
    it("selects the whole page, then hides the selected reviews together", async () => {
      await setupWithRows(EDIT, [review(1), review(2), review(3)]);
      expect(el().querySelector(".bulk__actions")).toBeNull();

      el().querySelector<HTMLInputElement>(".bulk__all input")!.click();
      await settle();
      expect(el().querySelector(".bulk__actions")?.textContent).toContain("COMMON.SELECTED");

      bulkButton("pi-eye-slash")!.click();
      await settle();
      dialogConfirm().click();
      await settle();

      expect(repo.hidden).toEqual([{ ids: [1, 2, 3] }]);
      expect(el().querySelector(".bulk__actions")).toBeNull(); // the selection is spent
    });

    it("shows the selected reviews", async () => {
      await setupWithRows(EDIT, [hidden(1), hidden(2)]);

      check(cards()[1])!.click();
      await settle();
      bulkButton("pi-eye")!.click();
      await settle();
      dialogConfirm().click();
      await settle();

      expect(repo.shown).toEqual([{ ids: [2] }]);
    });

    it("sends the whole mixed selection to Show on the All tab", async () => {
      await setupWithRows(EDIT, [hidden(1), reported(2)]);
      el().querySelector<HTMLInputElement>(".bulk__all input")!.click();
      await settle();

      bulkButton("pi-eye")!.click();
      await settle();
      dialogConfirm().click();
      await settle();

      expect(repo.shown).toEqual([{ ids: [1, 2] }]);
    });

    it("offers only Hide on the Visible tab and only Show on the Hidden tab", async () => {
      await setupWithRows(EDIT, [review(1)]);
      const openTab = async (index: number, row: ReturnType<typeof review>) => {
        tabs()[index].click();
        await settle();
        repo.resolve(response([row]));
        await settle();
        el().querySelector<HTMLInputElement>(".bulk__all input")!.click();
        await settle();
      };

      await openTab(1, review(1));
      expect(bulkButton("pi-eye-slash")).not.toBeNull();
      expect(bulkButton("pi-eye")).toBeNull();

      await openTab(2, hidden(2));
      expect(bulkButton("pi-eye")).not.toBeNull();
      expect(bulkButton("pi-eye-slash")).toBeNull();
    });

    it("says the Visible and Hidden tabs are empty rather than suggesting other filters", async () => {
      await setupWithRows(EDIT, [review(1)]);
      for (const [index, key] of [
        [1, "REVIEWS.VISIBLE_EMPTY_TITLE"],
        [2, "REVIEWS.HIDDEN_EMPTY_TITLE"],
      ] as const) {
        tabs()[index].click();
        await settle();
        repo.resolve(response([]));
        await settle();

        expect(text()).toContain(key);
      }
    });

    it("drops the selection when the tab changes", async () => {
      await setupWithRows(EDIT);
      check(cards()[0])!.click();
      await settle();
      expect(el().querySelector(".bulk__actions")).not.toBeNull();

      tabs()[1].click();
      await settle();
      repo.resolve(response([review(1)]));
      await settle();

      expect(el().querySelector(".bulk__actions")).toBeNull();
    });
  });
});
