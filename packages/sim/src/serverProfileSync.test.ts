import { describe, it, expect } from 'vitest';
import { adoptServerRank, initialProfile, legacyRatingChangeOf, resolveServerRank } from './playerRating';
import { RANK_SEASON, initialRankedProfile, rankScalar, settleRank } from './rank';

/**
 * THE LOCAL MIRROR vs THE SERVER (owner report 2026-08-19).
 *
 * The Career rating is a local mirror of this account's `profiles` row. Truncating `profiles` cleared the
 * ladder but every client kept displaying its old rating — "RATING 1078" beside "No runs yet" — because the
 * read collapsed "couldn't reach the server" and "the server has no rating for you" into one `null`, and the
 * caller kept the local value for both.
 *
 * `resolveServerRank` owns that ruling. The two failure-shaped inputs want OPPOSITE outcomes, which is the whole
 * point of the split and what these tests pin, plus the revision compare that keeps a late, older answer from
 * rolling a newer mirror back.
 */
describe('resolveServerRank / adoptServerRank — the medal mirror', () => {
  const fresh = initialProfile();
  const two = settleRank(settleRank(initialRankedProfile(), 1, 'a').profile, 1, 'b'); // rev 2, Bronze I 200
  const three = settleRank(two.profile, 2, 'c');                                     // rev 3, Bronze II 20 (crossed 250)
  const mirrorAt2 = adoptServerRank(fresh, two.profile)!;

  it('KEEPS the local mirror when we could not ask', () => {
    expect(resolveServerRank(mirrorAt2, undefined)).toBeNull();
  });

  it('RESETS to a fresh profile when the server answers "no row" — and reports no change when already fresh', () => {
    const next = resolveServerRank(mirrorAt2, null);
    expect(next).not.toBeNull();
    expect(next!.rank).toEqual(initialRankedProfile());
    expect(next!.rating).toBe(0);
    expect(next!.highestRating).toBe(0);
    expect(resolveServerRank(fresh, null)).toBeNull();
  });

  it('ADOPTS a newer server profile and re-derives the numeric fields from it', () => {
    const next = resolveServerRank(mirrorAt2, three.profile)!;
    expect(next.rank).toEqual(three.profile);
    expect(next.rating).toBe(rankScalar(three.profile.position));
    expect(next.highestRating).toBe(rankScalar(three.profile.highest));
    expect(next.season).toBe(RANK_SEASON);
  });

  it('REFUSES an OLDER server profile in the same season (a late answer never rolls the mirror back)', () => {
    const mirrorAt3 = adoptServerRank(fresh, three.profile)!;
    expect(adoptServerRank(mirrorAt3, two.profile)).toBeNull();
    expect(resolveServerRank(mirrorAt3, two.profile)).toBeNull();
  });

  it('reports NO CHANGE when the server agrees with the mirror', () => {
    expect(adoptServerRank(mirrorAt2, two.profile)).toBeNull();
  });

  it('a DIFFERENT season always adopts, whatever the revisions (a new season is newer by definition)', () => {
    const older = { ...two.profile, seasonId: RANK_SEASON - 1, revision: 40 };
    const mirror = adoptServerRank(fresh, older)!;
    expect(mirror.rank.revision).toBe(40);
    const next = adoptServerRank(mirror, { ...initialRankedProfile(), revision: 1 });
    expect(next).not.toBeNull();
    expect(next!.rank.seasonId).toBe(RANK_SEASON);
  });

  it('legacyRatingChangeOf projects the APPLIED delta + scalars for the surfaces still reading numbers', () => {
    // MMR ladder (R-RANK-MMR-01, retune 2026-12-05): 2nd in Bronze is +50, 200 -> 250 crosses into Bronze II 0.
    const change = legacyRatingChangeOf(three.result, adoptServerRank(fresh, three.profile)!);
    expect(change.ratingBefore).toBe(200);
    expect(change.ratingAfter).toBe(250);
    expect(change.ratingDelta, 'the scalar is the MMR, so it moves by the award').toBe(50);
    expect(change.promoted).toBe(true);
    expect(change.profile.rating).toBe(250);
  });
});
