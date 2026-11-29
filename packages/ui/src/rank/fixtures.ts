/**
 * RANK SCREEN FIXTURES — every state the post-game screen can show, as data, on the MMR ladder (owner
 * 2026-11-28: 250 MMR per division, four divisions per medal, the award from the starting medal's placement
 * table, no promotion or demotion games, no landing cushion: crossing a 250 line moves the division at once,
 * either way; the only floor is 0 at Bronze I). Drives the DEV preview (`RankScreenPreview`) and the jsdom
 * tests, so the owner can review each variant without playing eight games and a test can pin each one's text.
 * No fixture is ever shown to a player outside DEV.
 *
 * Every confirmed result is RESOLVED by the real rules (`resolveRank`), never hand-written, so a fixture can
 * never show a number the ladder would not produce.
 */
import { compareRank, resolveRank } from '@game/sim';
import type { RankPosition, RankResult, RankSubmission } from './types';
import { RANK_RULES } from './types';

export interface RankFixture {
  id: string;
  label: string;
  /** What the owner should see — folded into the DEV panel's hover hint. */
  expect: string;
  placement: number;
  submission: RankSubmission;
  result: RankResult | null;
  /** The profile's current position, for the states with no result yet (pending / retryable / rejected). */
  current: RankPosition | null;
  /** A truthful error for the rejected state. */
  error?: string;
}

const pos = (divisionIndex: number, points: number): RankPosition => ({ divisionIndex, points });

/** A confirmed result for a game finished `placement` from `before`, resolved by the current rules. */
const settled = (before: RankPosition, placement: number): RankResult => {
  const outcome = resolveRank(before, placement);
  const highestAfter = compareRank(outcome.after, before) > 0 ? { ...outcome.after } : { ...outcome.before };
  return {
    runId: `fixture-${placement}-${before.divisionIndex}-${before.points}`,
    seasonId: 3, rulesVersion: RANK_RULES.rulesVersion, revisionBefore: 10, revisionAfter: 11,
    ...outcome,
    highestAfter,
  };
};

// Division indices: Bronze 0–3, Silver 4–7, Gold 8–11, Platinum 12–15, Diamond 16–19, Ascendant 20–23.
export const RANK_FIXTURES: readonly RankFixture[] = [
  {
    id: 'gain', label: 'Gain', expect: 'Gold II 120 → 152, bar fills, +32 MMR (3rd in Gold)',
    placement: 3, submission: 'confirmed', current: null,
    result: settled(pos(9, 120), 3),
  },
  {
    id: 'loss', label: 'Loss', expect: 'Gold II 120 → 88, bar drains, −32 MMR (6th in Gold)',
    placement: 6, submission: 'confirmed', current: null,
    result: settled(pos(9, 120), 6),
  },
  {
    id: 'promo-division', label: 'Division up', expect: 'Gold II 230 → Gold III 36: bar fills to the end, crest/tier transition, new bar fills 0 → 36, +56 MMR, no outcome line',
    placement: 2, submission: 'confirmed', current: null,
    result: settled(pos(9, 230), 2),
  },
  {
    id: 'promo-medal', label: 'Medal up', expect: 'Gold IV 200 → Platinum I 30: bar fills to the end, crest changes medal, medal fanfare, new bar fills 0 → 30, +80 MMR',
    placement: 1, submission: 'confirmed', current: null,
    result: settled(pos(11, 200), 1),
  },
  {
    id: 'promo-silver', label: 'Silver up', expect: 'Bronze IV 180 → Silver I 30: medal transition, +100 MMR, no timer notice (every lobby has the same Gold Fuse, R-TIMER-FUSE-01)',
    placement: 1, submission: 'confirmed', current: null,
    result: settled(pos(3, 180), 1),
  },
  {
    id: 'demo-division', label: 'Division down', expect: 'Gold II 20 → Gold I 190: bar drains to 0, crest/tier transitions down inside Gold, Gold I bar drains from full to 190, −80 MMR, no outcome line',
    placement: 8, submission: 'confirmed', current: null,
    result: settled(pos(9, 20), 8),
  },
  {
    id: 'demo-medal', label: 'Medal down', expect: 'Diamond I 40 → Platinum IV 220: bar drains to 0, crest drops a MEDAL, Platinum IV bar drains from full to 220, −70 MMR (7th in Diamond)',
    placement: 7, submission: 'confirmed', current: null,
    result: settled(pos(16, 40), 7),
  },
  {
    id: 'floor', label: 'Bronze floor', expect: 'Bronze I 10 → 0 shows −60 MMR (the 8th place award) and the bar empties; the floor stops it at 0',
    placement: 8, submission: 'confirmed', current: null,
    result: settled(pos(0, 10), 8),
  },
  {
    id: 'floor-zero', label: 'Bronze floor (at 0)', expect: 'Bronze I 0 → 0: −42 MMR printed, the bar stays empty',
    placement: 7, submission: 'confirmed', current: null,
    result: settled(pos(0, 0), 7),
  },
  {
    id: 'promo-ascendant', label: 'Into Ascendant IV', expect: 'Ascendant III 230 → Ascendant IV 30: bar fills to the end, crest transition, then the uncapped MMR counter (no x / 250), +50 MMR',
    placement: 1, submission: 'confirmed', current: null,
    result: settled(pos(22, 230), 1),
  },
  {
    id: 'ascendant', label: 'Ascendant IV (uncapped)', expect: 'Ascendant IV 90 → 140: uncapped MMR counter in place of x / 250, no false promotion, no outcome line',
    placement: 1, submission: 'confirmed', current: null,
    result: settled(pos(23, 90), 1),
  },
  {
    id: 'pending', label: 'Pending', expect: 'Placement + current crest, "Updating rank…", Continue usable',
    placement: 2, submission: 'pending', current: pos(9, 120), result: null,
  },
  {
    id: 'retryable', label: 'Retryable', expect: '"Rank update pending" + Retry + Continue',
    placement: 2, submission: 'retryable', current: pos(9, 120), result: null,
  },
  {
    id: 'rejected', label: 'Rejected', expect: 'A truthful error with the reason; no "Unrated" mislabel',
    placement: 5, submission: 'rejected', current: pos(9, 120), result: null,
    error: 'The server rejected this result: season 2 rules are no longer accepted. Update the game to rank this run.',
  },
  {
    id: 'unrated', label: 'Unrated (practice)', expect: 'Placement + "Unrated", no rank movement',
    placement: 4, submission: 'unrated', current: null, result: null,
  },
];

export const fixtureById = (id: string): RankFixture | undefined => RANK_FIXTURES.find((f) => f.id === id);
