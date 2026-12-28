import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiResponse } from "@shared/model/api_response.model";
import { BARBER_REPOSITORY } from "../../barbers/repository/barber.repository";
import { REVIEW_REPOSITORY } from "../repository/review.repository";
import { ReviewsService } from "./reviews.service";

const ok = <T>(data: T): ApiResponse<T> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data,
});

describe("ReviewsService — presets from a link", () => {
  let service: ReviewsService;
  let getReviews: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getReviews = vi.fn(() => of(ok([])));
    TestBed.configureTestingModule({
      providers: [
        { provide: REVIEW_REPOSITORY, useValue: { getReviews } },
        { provide: BARBER_REPOSITORY, useValue: { getBarbers: () => of(ok([])) } },
      ],
    });
    service = TestBed.inject(ReviewsService);
  });

  it("opens on the asked branch with low ratings only", () => {
    service.initialize({ branchId: 4, lowRatingOnly: true });

    expect(getReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ branchId: 4, lowRatingOnly: true }),
    );
  });

  it("loads the barbers of the branch a link asks for", () => {
    const getBarbers = vi.spyOn(TestBed.inject(BARBER_REPOSITORY), "getBarbers");

    service.initialize({ branchId: 4 });

    expect(getBarbers).toHaveBeenCalledWith(expect.objectContaining({ branchId: 4 }));
  });

  it("opens with no filters when nothing was asked", () => {
    service.initialize({ branchId: 4, lowRatingOnly: true });
    service.initialize();

    const query = getReviews.mock.calls.at(-1)![0];
    expect(query.branchId).toBeUndefined();
    expect(query.lowRatingOnly).toBeUndefined();
  });
});
