import { ReviewReportReason } from "@modules/reviews/model/review.model";
import type { MockBooking, MockReview, MockReviewReport } from "./mock-db";

/**
 * The mock's reviews: ten reviews of the seed bookings (the customer, barber, branch and booked
 * items are read from the booking). They cover what the screen has to handle — five stars with a
 * comment, stars only (no comment), a low rating from the barber, a low rating from the branch, and
 * two hidden ones (offensive and spam) with the staff member and the internal note.
 *
 * `bookingId` → [barber stars, branch stars, comment, days ago, hide note (hidden when set)].
 * The first review is the newest.
 */
const SEED: ReadonlyArray<
  readonly [
    bookingId: number,
    barber: number,
    branch: number,
    comment: string | null,
    daysAgo: number,
    hideNote?: string,
  ]
> = [
  [411, 5, 5, "Very professional, thank you!", 1],
  [407, 5, 5, "Clean fade, exactly what I asked for. Will book again.", 3],
  [406, 4, 5, "Great service, a bit of a wait at the start.", 5],
  [405, 1, 2, "Rude and late. Never again!!!", 6, "Abusive language"],
  [404, 5, 4, null, 8],
  [403, 3, 3, "Okay, nothing special.", 9],
  [402, 2, 5, "The barber rushed the haircut.", 11],
  [408, 5, 5, "Best beard trim in town.", 12],
  [409, 4, 1, "The barber was great but the chairs were dirty.", 14],
  [410, 1, 1, "Visit my page for cheap offers!", 15, "Spam"],
];

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/**
 * `bookingId` → its reports: [reason, note, hours after the review, closed]. Two reviews wait for
 * staff (two reports and one); the hidden 405 keeps a report that hiding it closed.
 */
const REPORTS: Readonly<
  Record<number, ReadonlyArray<readonly [ReviewReportReason, string | null, number, boolean?]>>
> = {
  402: [
    [ReviewReportReason.Offensive, "Unfair words about the barber", 17],
    [ReviewReportReason.Other, null, 5],
  ],
  405: [[ReviewReportReason.Offensive, "Insulting language", 0.5, true]],
  409: [[ReviewReportReason.Spam, null, 3]],
};

/** Who hid the seed's hidden reviews. */
export const SEED_MODERATOR = "Mona Samir";

export function buildReviewSeed(
  bookings: readonly MockBooking[],
  now: Date = new Date(),
): MockReview[] {
  return SEED.filter(([bookingId]) => bookings.some((b) => b.id === bookingId)).map(
    ([bookingId, barberRating, branchRating, comment, daysAgo, hideNote], index) => {
      const createdAt = new Date(now.getTime() - daysAgo * DAY_MS);

      const hiddenAt = hideNote ? new Date(createdAt.getTime() + HOUR_MS).toISOString() : null;
      // Reporters are other customers than the one who wrote the review; newest first.
      const author = bookings.find((b) => b.id === bookingId)?.customerId;
      const reporters = [...new Set(bookings.map((b) => b.customerId))].filter((c) => c !== author);
      const reports: MockReviewReport[] = (REPORTS[bookingId] ?? []).map(
        ([reason, note, hoursAfter, closed], i) => ({
          id: bookingId * 10 + i,
          customerId: reporters[i % reporters.length],
          reason,
          note,
          createdAt: new Date(createdAt.getTime() + hoursAfter * HOUR_MS).toISOString(),
          resolvedAt: closed ? hiddenAt : null,
          resolvedByName: closed ? SEED_MODERATOR : null,
        }),
      );

      return {
        id: 50 - index,
        bookingId,
        barberRating,
        branchRating,
        comment,
        createdAt: createdAt.toISOString(),
        hiddenAt,
        hiddenByName: hideNote ? SEED_MODERATOR : null,
        hideNote: hideNote ?? null,
        reports,
      };
    },
  );
}
