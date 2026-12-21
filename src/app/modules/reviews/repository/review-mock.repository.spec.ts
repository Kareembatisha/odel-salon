import { TestBed } from "@angular/core/testing";
import { TranslateModule } from "@ngx-translate/core";
import { Observable, firstValueFrom } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MockDb } from "@core/mock/mock-db";
import { AuthService } from "../../auth/service/auth.service";
import { ReviewTab, ReviewsQuery } from "../model/review.model";
import { ReviewMockRepository } from "./review-mock.repository";

describe("ReviewMockRepository", () => {
  let repo: ReviewMockRepository;
  let db: MockDb;

  async function settle<T>(obs: Observable<T>): Promise<T> {
    const result = firstValueFrom(obs);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    return result;
  }
  async function failure(obs: Observable<unknown>): Promise<{ status: number }> {
    try {
      await settle(obs);
    } catch (e) {
      return e as { status: number };
    }
    throw new Error("expected the call to fail");
  }
  const list = (q: Partial<ReviewsQuery> = {}) =>
    settle(repo.getReviews({ tab: ReviewTab.All, pageNumber: 1, pageSize: 100, ...q }));
  const ids = async (q: Partial<ReviewsQuery> = {}) => (await list(q)).data!.map((r) => r.id);
  const review = (id: number) => db.reviews.find((r) => r.id === id)!;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: AuthService, useValue: { currentUser: () => ({ fullName: "Sara Admin" }) } },
      ],
    });
    repo = TestBed.inject(ReviewMockRepository);
    db = TestBed.inject(MockDb);
  });

  afterEach(() => vi.useRealTimers());

  describe("seed", () => {
    it("has ten reviews, the newest first, two of them hidden", async () => {
      const res = await list();
      const dates = res.data!.map((r) => r.createdAt);

      expect(res.data).toHaveLength(10);
      expect(dates).toEqual([...dates].sort().reverse());
      expect(res.data!.filter((r) => r.isHidden)).toHaveLength(2);
    });

    it("reads the customer, barber, branch and booked items from the booking", async () => {
      const r = (await list()).data![0];

      expect(r.bookingNumber).toMatch(/^OD-/);
      expect(r.customerName).toBeTruthy();
      expect(r.barberName).toBeTruthy();
      expect(r.branchNameEn).toBeTruthy();
      expect(r.items.length).toBeGreaterThan(0);
    });

    it("includes stars-only reviews (comment null) and low ratings flagged on every row", async () => {
      const res = (await list()).data!;

      expect(res.some((r) => r.comment === null)).toBe(true);
      for (const r of res) {
        expect(r.isLowRating, `review ${r.id}`).toBe(r.barberRating <= 2 || r.branchRating <= 2);
      }
      expect(res.some((r) => r.isLowRating)).toBe(true);
    });

    it("shows who hid a hidden review, when, and the note — and nothing on a visible one", async () => {
      for (const r of (await list()).data!) {
        if (r.isHidden) {
          expect(r.hiddenAt).toBeTruthy();
          expect(r.hiddenByName).toBe("Mona Samir");
          expect(r.hideNote).toBeTruthy();
        } else {
          expect([r.hiddenAt, r.hiddenByName, r.hideNote]).toEqual([null, null, null]);
        }
      }
    });
  });

  describe("getReviews", () => {
    it("counts the tabs, and they ignore the tab", async () => {
      const all = (await list()).meta!.additionalData;
      const hidden = (await list({ tab: ReviewTab.Hidden })).meta!.additionalData;

      expect(all).toEqual({ allCount: 10, visibleCount: 8, hiddenCount: 2, reportedCount: 2 });
      expect(hidden).toEqual(all);
    });

    it("lists only the visible or only the hidden reviews by tab", async () => {
      const visible = (await list({ tab: ReviewTab.Visible })).data!;
      const hidden = (await list({ tab: ReviewTab.Hidden })).data!;

      expect(visible).toHaveLength(8);
      expect(visible.every((r) => !r.isHidden)).toBe(true);
      expect(hidden).toHaveLength(2);
      expect(hidden.every((r) => r.isHidden)).toBe(true);
    });

    it("filters by the barber's stars", async () => {
      const five = (await list({ stars: 5 })).data!;

      expect(five.length).toBeGreaterThan(0);
      expect(five.every((r) => r.barberRating === 5)).toBe(true);
    });

    it("low ratings only: the barber or the branch got 2 stars or fewer", async () => {
      const low = (await list({ lowRatingOnly: true })).data!;

      expect(low.length).toBeGreaterThan(0);
      expect(low.every((r) => r.barberRating <= 2 || r.branchRating <= 2)).toBe(true);
    });

    it("searches the customer's name and the comment, ignoring case", async () => {
      const byComment = (await list({ search: "CHEAP OFFERS" })).data!;
      expect(byComment.map((r) => r.comment)).toEqual([expect.stringContaining("cheap offers")]);

      const name = (await list()).data![0].customerName;
      const byName = (await list({ search: name.toLowerCase() })).data!;
      expect(
        byName.every(
          (r) =>
            r.customerName === name || (r.comment ?? "").toLowerCase().includes(name.toLowerCase()),
        ),
      ).toBe(true);
      expect(byName.length).toBeGreaterThan(0);
    });

    it("filters by branch and barber", async () => {
      const first = (await list()).data![0];

      expect((await ids({ branchId: first.branchId })).length).toBe(10);
      expect(await ids({ branchId: 999 })).toEqual([]);
      const byBarber = (await list({ barberId: first.barberId })).data!;
      expect(byBarber.every((r) => r.barberId === first.barberId)).toBe(true);
    });

    it("makes the tab counts follow the other filters", async () => {
      const res = await list({ lowRatingOnly: true });
      const counts = res.meta!.additionalData as Record<string, number>;

      expect(counts["allCount"]).toBe(counts["visibleCount"] + counts["hiddenCount"]);
      expect(counts["allCount"]).toBeLessThan(10);
    });

    it("pages the list", async () => {
      const second = await list({ pageNumber: 2, pageSize: 4 });

      expect(second.data).toHaveLength(4);
      expect(second.meta).toMatchObject({
        currentPage: 2,
        totalPages: 3,
        totalCount: 10,
        hasPreviousPage: true,
        hasNextPage: true,
      });
    });
  });

  describe("hideReviews", () => {
    it("hides the reviews with the time, the signed-in staff member and the note", async () => {
      await settle(repo.hideReviews({ ids: [50, 49], note: "  Not relevant " }));

      for (const id of [50, 49]) {
        expect(review(id)).toMatchObject({
          hiddenByName: "Sara Admin",
          hideNote: "Not relevant",
        });
        expect(review(id).hiddenAt).toBe("2026-12-04T10:00:00.000Z");
      }
      expect((await list()).meta!.additionalData).toMatchObject({ hiddenCount: 4 });
    });

    it("accepts a hide without a note", async () => {
      await settle(repo.hideReviews({ ids: [50] }));

      expect(review(50).hideNote).toBeNull();
      expect(review(50).hiddenAt).not.toBeNull();
    });

    it("keeps the first hidden time, user and note of a review that is already hidden", async () => {
      const hidden = db.reviews.find((r) => r.hiddenAt)!;
      const before = { ...hidden };

      await settle(repo.hideReviews({ ids: [hidden.id], note: "Later note" }));

      expect(review(hidden.id)).toEqual(before);
    });

    it("answers 404 when any id is unknown, and changes nothing", async () => {
      const error = await failure(repo.hideReviews({ ids: [50, 999] }));

      expect(error.status).toBe(404);
      expect(review(50).hiddenAt).toBeNull();
    });

    it("answers 400 for an empty list and for a note over 500 characters", async () => {
      expect((await failure(repo.hideReviews({ ids: [] }))).status).toBe(400);
      expect((await failure(repo.hideReviews({ ids: [50], note: "x".repeat(501) }))).status).toBe(
        400,
      );
      expect(
        (await settle(repo.hideReviews({ ids: [50], note: "x".repeat(500) }))).statusCode,
      ).toBe(200);
    });
  });

  describe("reports", () => {
    const reported = async () => (await list({ tab: ReviewTab.Reported })).data!;
    const openOf = (id: number) => review(id).reports.filter((r) => r.resolvedAt === null);

    it("lists the visible reviews with open reports, newest report first", async () => {
      const rows = await reported();

      expect(rows.map((r) => r.openReportsCount)).toEqual([2, 1]);
      expect(rows.every((r) => !r.isHidden)).toBe(true);
      const dates = rows[0].reports.map((r) => r.createdAt);
      expect(dates).toEqual([...dates].sort().reverse());
      expect(
        rows[0].reports.every((r) => r.customerName && r.customerName !== rows[0].customerName),
      ).toBe(true);
    });

    it("dismiss keeps the review published and closes its reports", async () => {
      const [first] = await reported();

      await settle(repo.dismissReports({ ids: [first.id] }));

      expect(review(first.id).hiddenAt).toBeNull();
      expect(openOf(first.id)).toEqual([]);
      expect(review(first.id).reports[0].resolvedByName).toBe("Sara Admin");
      expect((await list()).meta!.additionalData).toMatchObject({ reportedCount: 1 });
    });

    it("dismiss answers 404 for an unknown id and changes nothing; 400 for an empty list", async () => {
      const [first] = await reported();

      expect((await failure(repo.dismissReports({ ids: [first.id, 999] }))).status).toBe(404);
      expect(openOf(first.id)).toHaveLength(2);
      expect((await failure(repo.dismissReports({ ids: [] }))).status).toBe(400);
    });

    it("hiding closes the reports, and showing the review again leaves them closed", async () => {
      const [first] = await reported();

      await settle(repo.hideReviews({ ids: [first.id] }));
      expect(openOf(first.id)).toEqual([]);
      await settle(repo.showReviews({ ids: [first.id] }));
      expect(await ids({ tab: ReviewTab.Reported })).not.toContain(first.id);
    });

    it("showing a hidden review closes what is still open on it; a visible one is untouched", async () => {
      const [first] = await reported();
      await settle(repo.showReviews({ ids: [first.id] }));
      expect(openOf(first.id)).toHaveLength(2);

      review(first.id).hiddenAt = "2026-12-01T00:00:00.000Z";
      await settle(repo.showReviews({ ids: [first.id] }));
      expect(openOf(first.id)).toEqual([]);
    });
  });

  describe("showReviews", () => {
    it("shows hidden reviews again and clears the hidden time, user and note", async () => {
      const hidden = db.reviews.find((r) => r.hiddenAt)!;

      await settle(repo.showReviews({ ids: [hidden.id] }));

      expect(review(hidden.id)).toMatchObject({
        hiddenAt: null,
        hiddenByName: null,
        hideNote: null,
      });
    });

    it("leaves a visible review as it is", async () => {
      const before = { ...review(50) };

      await settle(repo.showReviews({ ids: [50] }));

      expect(review(50)).toEqual(before);
    });

    it("answers 404 when any id is unknown, and changes nothing", async () => {
      const hidden = db.reviews.find((r) => r.hiddenAt)!;

      expect((await failure(repo.showReviews({ ids: [hidden.id, 999] }))).status).toBe(404);
      expect(review(hidden.id).hiddenAt).not.toBeNull();
    });
  });
});
