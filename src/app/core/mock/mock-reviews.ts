import type { MockBooking, MockReview } from "./mock-db";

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

/** Who hid the seed's hidden reviews. */
export const SEED_MODERATOR = "Mona Samir";

export function buildReviewSeed(
  bookings: readonly MockBooking[],
  now: Date = new Date(),
): MockReview[] {
  return SEED.filter(([bookingId]) => bookings.some((b) => b.id === bookingId)).map(
    ([bookingId, barberRating, branchRating, comment, daysAgo, hideNote], index) => {
      const createdAt = new Date(now.getTime() - daysAgo * DAY_MS);

      return {
        id: 50 - index,
        bookingId,
        barberRating,
        branchRating,
        comment,
        createdAt: createdAt.toISOString(),
        hiddenAt: hideNote ? new Date(createdAt.getTime() + HOUR_MS).toISOString() : null,
        hiddenByName: hideNote ? SEED_MODERATOR : null,
        hideNote: hideNote ?? null,
      };
    },
  );
}
