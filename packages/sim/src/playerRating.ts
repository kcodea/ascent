/**
 * The player's ladder profile: a local mirror of the server's MEDAL rank (`rank.ts`), plus the numbers older
 * screens still read off it (the rating scalar and its high-water marks).
 *
 * The retired 17-round course once computed rating changes here, from a run's wins against its Line. That math is
 * gone: the server settles every rated game and {@link adoptServerRank} mirrors the answer. The Line fields stay on
 * the stored profile because saved profiles carry them.
 *
 * Deterministic and side-effect-free: no storage, no `Math.random`. Persistence lives in the UI (`profileStore`).
 */

import {
  RANK_SEASON, compareRank, initialRankedProfile, rankScalar, type RankResult, type RankedProfile,
} from './rank';

export interface PlayerProfile {
  /** The ladder season this profile belongs to. A stored profile from an older season is RESET on load —
   *  the true season reset (owner ask 2026-07-31). Season 1 = the course-rating era; season 2 = the numeric
   *  lobby ladder; season 3 = the MEDAL ladder (`rank`). Bump {@link CURRENT_SEASON} to reset everyone. */
  season?: number;
  /** MEDAL RANK (season 3, owner 2026-09-20) — the authoritative ladder state, mirrored from the server
   *  (`RankedProfile` in `rank.ts`). Everything below it is DERIVED from this now: `rating` is the reporting
   *  scalar `100 × divisionIndex + points` so the numeric surfaces keep working, and the Line re-derives from
   *  that scalar. */
  rank: RankedProfile;
  /** Skill rating. Since season 3 this is the DERIVED scalar of `rank.position` (`rankScalar`), kept so
   *  legacy numeric surfaces (title / Rankings / Career) still read a number. Floored at 0. */
  rating: number;
  /** The Line tier currently assigned ({@link MIN_LINE}–{@link MAX_LINE}). Re-derived from the
   *  rating on every server answer. */
  currentLine: number;
  /** Career high-water marks (never decrease). */
  highestRating: number;
  highestLine: number;
}

/** The live ladder season — bumping this resets every stored profile on next load. Season 3 = medals; the
 *  server's `settle_rank` carries the same number and refuses any other (see `rank.ts` / the runbook). */
export const CURRENT_SEASON = RANK_SEASON;

/** Starting rating for a new player: 0 → **Line 7** (the bottom band), so everyone climbs up from the floor. */
export const STARTING_RATING = 0;
export const MIN_LINE = 7;
export const MAX_LINE = 12;
/** The Line for a rating. */
export function lineForRating(rating: number): number {
  if (rating >= 2400) return 12;
  if (rating >= 2000) return 11;
  if (rating >= 1600) return 10;
  if (rating >= 1200) return 9;
  if (rating >= 800) return 8;
  return MIN_LINE;
}

/** A fresh profile: {@link STARTING_RATING} (0 → Line 7) — a new player starts at the bottom of the ladder. */
export function initialProfile(): PlayerProfile {
  const line = lineForRating(STARTING_RATING);
  return { season: CURRENT_SEASON, rank: initialRankedProfile(), rating: STARTING_RATING, currentLine: line, highestRating: STARTING_RATING, highestLine: line };
}

/**
 * Adopt the SERVER's ranked profile over the local mirror (the medal ladder's authority is `settle_rank`; the
 * client only ever mirrors). Returns `null` when nothing should change:
 *   • the server copy is OLDER than the mirror in the same season (`revision` compare) — a late answer from a
 *     queued/older submission, or a boot fetch that raced a settlement — must never roll a newer profile back;
 *   • the server copy is identical to the mirror.
 * A different season always adopts (a new season is newer by definition). The legacy numeric fields are
 * re-derived: `rating` = the position's scalar, the high-water marks from `highest`, the Line from the scalar
 * (no hysteresis — the server number is a ruling, not a match result).
 */
export function adoptServerRank(profile: PlayerProfile, server: RankedProfile): PlayerProfile | null {
  const local = profile.rank;
  if (local && server.seasonId === local.seasonId && server.revision < local.revision) return null;
  if (local && sameRankedProfile(local, server)) return null;
  const rating = rankScalar(server.position);
  const highestRating = rankScalar(server.highest);
  return {
    ...profile,
    season: CURRENT_SEASON,
    rank: {
      seasonId: server.seasonId, rulesVersion: server.rulesVersion, revision: server.revision,
      position: { ...server.position }, highest: { ...server.highest },
    },
    rating,
    currentLine: lineForRating(rating),
    highestRating: Math.max(highestRating, rating),
    highestLine: lineForRating(Math.max(highestRating, rating)),
  };
}

/** Reconcile the local mirror against a server READ of the ranked profile — a three-way
 *  contract (owner report 2026-08-19: a wiped ladder left clients showing their old rating forever): `undefined` =
 *  couldn't ask (keep local, a network blip must never blank a rating), `null` = asked, no row (fresh profile,
 *  high-water marks included), a profile = adopt (subject to the revision compare). */
export function resolveServerRank(
  profile: PlayerProfile,
  server: RankedProfile | null | undefined,
): PlayerProfile | null {
  if (server === undefined) return null;
  if (server === null) {
    const fresh = initialProfile();
    return profile.rank && sameRankedProfile(profile.rank, fresh.rank) && profile.season === fresh.season
      && profile.rating === fresh.rating && profile.highestRating === fresh.highestRating
      ? null : fresh;
  }
  return adoptServerRank(profile, server);
}

function sameRankedProfile(a: RankedProfile, b: RankedProfile): boolean {
  return a.seasonId === b.seasonId && a.rulesVersion === b.rulesVersion && a.revision === b.revision
    && compareRank(a.position, b.position) === 0 && compareRank(a.highest, b.highest) === 0
    && (a.position.demotionReady === true) === (b.position.demotionReady === true);
}

/** Project a confirmed `RankResult` onto the legacy `RatingChange` shape, so the surfaces that still read
 *  `lastRating` / `ratingDelta` (end screen, Career rows, replay results) show the medal ladder's numbers —
 *  the scalar before/after and the APPLIED delta — until they are medal-aware. `profile` is the adopted
 *  post-result profile. */
export function legacyRatingChangeOf(result: RankResult, profile: PlayerProfile): RatingChange {
  const ratingBefore = rankScalar(result.before);
  const ratingAfter = rankScalar(result.after);
  return {
    ratingBefore, ratingAfter, ratingDelta: result.appliedDelta,
    promoted: result.promoted, demoted: result.demoted,
    profile,
  };
}

/** A finished game's rating change, in the shape the end screen and the run history read. */
export interface RatingChange {
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  promoted: boolean;
  demoted: boolean;
  /** The updated profile to persist. */
  profile: PlayerProfile;
}
