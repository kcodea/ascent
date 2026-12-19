/**
 * SERVER-SIDE MMR ladder — the rules mirror the `submit-rating` Edge Function and the Versus Worker check the
 * database's answer against (medal gates 2026-09-20; replaced by the flat MMR ladder 2026-11-28).
 *
 * The AUTHORITATIVE write is the `settle_rank` plpgsql function: it locks the profile row, dedupes against the
 * `rank_results` ledger, resolves and commits in ONE transaction. This file is the same rules in TypeScript,
 * byte-for-byte in behaviour with `packages/sim/src/rank.ts` (`resolveRank`): the client's parity test
 * (`packages/ui/src/lobbyRatingParity.test.ts`) drives the same fixtures through both, and the Edge Function
 * re-derives every settlement here and flags a `parity: false` in its response if the SQL ever disagrees.
 *
 * Deno module (no npm) — dependency-free so it bundles cleanly into the function AND imports into the repo's
 * Node test without a runtime bridge. Change the numbers here, in `rank.ts`, and in `settle_rank` together,
 * and bump `RANK_RULES_VERSION` in all three.
 *
 * THE LADDER (owner 2026-11-28): MMR = 250 × division + points; 6 medals × 4 divisions × 250 = 1000 MMR per
 * medal; the award is the placement table of the medal the game STARTED in; no promotion / demotion games, no
 * padding, the only floor is 0; Ascendant IV is uncapped; no lobby-strength bonus (strength is still recorded).
 */

/** The live ladder season (internal counter; 4 = "Season 0 - Pre Alpha", owner 2026-12-14). Mirrors RANK_SEASON in
 *  packages/sim/src/rank.ts and `rank_season()` in SQL; lobbyRatingParity.test.ts checks the three agree. */
export const RANK_SEASON = 4;
export const RANK_RULES_VERSION = 2;
export const RANK_DIVISION_POINTS = 250;
export const RANK_DIVISIONS_PER_MEDAL = 4;
export const RANK_TOP_DIVISION = 23;
/** MMR by final placement for a game started in each medal (Bronze … Ascendant), index 0 = 1st … 7 = 8th.
 *  MUST equal `RANK_RULES.placementAwardsByMedal` in the sim. */
export const RANK_PLACEMENT_AWARDS_BY_MEDAL: readonly (readonly number[])[] = [
  [100, 50, 25, 15, -9, -24, -42, -60],
  [90, 45, 23, 14, -11, -28, -49, -70],
  [80, 40, 20, 12, -12, -32, -56, -80],
  [70, 35, 18, 11, -14, -36, -63, -90],
  [60, 30, 15, 9, -15, -40, -70, -100],
  [50, 25, 13, 3, -24, -56, -90, -110],
];
const RANK_PLACES = 8;

// ── LOBBY STRENGTH (owner 2026-09-22) — mirror of packages/sim/src/lobbyStrength.ts ──────────────────────
// The strength of a table is the mean over the seven opponent seats of each seat's SMOOTHED win rate from the
// `run_fight_records` view: `(wins + 10) / (fights + 20)` (an unserved run reads 0.5), a generated seat
// (`bot:` key) a fixed 0.25; `round(100 × mean)`. Since 2026-11-28 it is DISPLAY ONLY: it is recorded on the
// result but never moves MMR. `strengthBonusOf` below is the retired v1 bonus, kept so an old row re-derives.
export const STRENGTH_PRIOR_WINS = 10;
export const STRENGTH_PRIOR_FIGHTS = 20;
export const STRENGTH_BOT_RATE = 0.25;
export const STRENGTH_BONUS_MAX = 15;
export const STRENGTH_BONUS_FLOOR = 50;
export const STRENGTH_BONUS_SPAN = 100 - STRENGTH_BONUS_FLOOR;
/** Placement weights, index 0 = 1st … 3 = 4th; 5th to 8th have no entry (no bonus). */
export const STRENGTH_PLACEMENT_WEIGHTS: readonly number[] = Object.freeze([1.0, 0.8, 0.62, 0.47]);
/** Tier cuts (labels only; the bonus reads the number): Easy < 35, Even 35–54, Hard 55–69, Brutal ≥ 70. */
export const STRENGTH_TIER_EVEN = 35;
export const STRENGTH_TIER_HARD = 55;
export const STRENGTH_TIER_BRUTAL = 70;

export interface StrengthInput { key: string; fights: number; wins: number }

export const seatStrengthRate = (i: StrengthInput): number => {
  if (i.key.startsWith('bot:')) return STRENGTH_BOT_RATE;
  const fights = Math.max(0, i.fights);
  const wins = Math.min(fights, Math.max(0, i.wins));
  return (wins + STRENGTH_PRIOR_WINS) / (fights + STRENGTH_PRIOR_FIGHTS);
};

/** 0–100; an empty list (no opponents known) reads 50. */
export function lobbyStrengthValue(inputs: readonly StrengthInput[]): number {
  const mean = inputs.length === 0 ? 0.5 : inputs.reduce((sum, i) => sum + seatStrengthRate(i), 0) / inputs.length;
  return Math.max(0, Math.min(100, Math.round(100 * mean)));
}

export function strengthTierOf(value: number): 'Easy' | 'Even' | 'Hard' | 'Brutal' {
  return value >= STRENGTH_TIER_BRUTAL ? 'Brutal' : value >= STRENGTH_TIER_HARD ? 'Hard' : value >= STRENGTH_TIER_EVEN ? 'Even' : 'Easy';
}

/** The placement's weight on the bonus: 1.0 / 0.8 / 0.62 / 0.47 for 1st to 4th, 0 for 5th to 8th. */
export function strengthPlacementWeight(placement: number): number {
  return Number.isInteger(placement) && placement >= 1 && placement <= STRENGTH_PLACEMENT_WEIGHTS.length
    ? STRENGTH_PLACEMENT_WEIGHTS[placement - 1]!
    : 0;
}

/** The top-4 bonus at strength `value`: `round(max × weight × clamp((value − 30) / 70, 0, 1))` — the SAME
 *  multiplication order as the sim and the SQL, so the doubles agree before the round; 0 for 5th to 8th and
 *  for a null strength. */
export function strengthBonusOf(value: number | null | undefined, placement: number): number {
  const weight = strengthPlacementWeight(placement);
  if (weight <= 0 || value == null || !Number.isFinite(value)) return 0;
  const t = Math.max(0, Math.min(1, (value - STRENGTH_BONUS_FLOOR) / STRENGTH_BONUS_SPAN));
  return Math.round(STRENGTH_BONUS_MAX * weight * t);
}

export interface RankPosition { divisionIndex: number; points: number; demotionReady?: boolean }

export interface RankOutcome {
  placement: number;
  before: RankPosition;
  after: RankPosition;
  baseDelta: number;
  /** RETIRED (v1 bonus): always 0. */
  strengthBonus: number;
  appliedDelta: number;
  cappedPoints: number;
  /** RETIRED gate fields: always false / null. */
  wasPromotionGame: boolean;
  promotionKind: 'division' | 'medal' | null;
  requiredFinish: number | null;
  promotionUnlocked: boolean;
  promoted: boolean;
  wasDemotionGame: boolean;
  demotionUnlocked: boolean;
  demoted: boolean;
}

export const rankScalar = (p: RankPosition): number => RANK_DIVISION_POINTS * p.divisionIndex + p.points;

/** The position at `mmr` (floored at 0; the top division absorbs everything above its line). */
export function positionFromMmr(mmr: number): RankPosition {
  const m = Math.max(0, Math.floor(mmr));
  const divisionIndex = Math.min(RANK_TOP_DIVISION, Math.floor(m / RANK_DIVISION_POINTS));
  return { divisionIndex, points: m - RANK_DIVISION_POINTS * divisionIndex, demotionReady: false };
}

/** True for a placement the ladder accepts (an integer 1–8). */
export const isValidPlacement = (p: unknown): p is number =>
  typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= RANK_PLACES;

/**
 * Resolve ONE rated game — identical to `resolveRank` in the sim and to `settle_rank`: the award is the table
 * of the medal the game started in; MMR after = max(0, before + award); the division is re-derived from it.
 */
export function resolveRankOutcome(before: RankPosition, placement: number): RankOutcome {
  if (!isValidPlacement(placement)) throw new RangeError(`placement ${String(placement)}`);
  const start: RankPosition = { divisionIndex: before.divisionIndex, points: before.points, demotionReady: false };
  const medal = Math.min(RANK_PLACEMENT_AWARDS_BY_MEDAL.length - 1, Math.floor(start.divisionIndex / RANK_DIVISIONS_PER_MEDAL));
  const baseDelta = RANK_PLACEMENT_AWARDS_BY_MEDAL[medal]![placement - 1]!;
  const after = positionFromMmr(rankScalar(start) + baseDelta);
  const appliedDelta = rankScalar(after) - rankScalar(start);
  return {
    placement, before: start, after, baseDelta, strengthBonus: 0, appliedDelta,
    cappedPoints: Math.max(0, Math.abs(baseDelta) - Math.abs(appliedDelta)),
    wasPromotionGame: false, promotionKind: null, requiredFinish: null, promotionUnlocked: false,
    promoted: after.divisionIndex > start.divisionIndex,
    wasDemotionGame: false, demotionUnlocked: false,
    demoted: after.divisionIndex < start.divisionIndex,
  };
}

/** Field-by-field equality of two outcomes (what the runtime parity check compares). */
export function sameRankOutcome(a: RankOutcome, b: RankOutcome): boolean {
  return a.placement === b.placement
    && a.before.divisionIndex === b.before.divisionIndex && a.before.points === b.before.points
    && a.after.divisionIndex === b.after.divisionIndex && a.after.points === b.after.points
    && (a.after.demotionReady === true) === (b.after.demotionReady === true)
    && a.baseDelta === b.baseDelta && a.strengthBonus === b.strengthBonus && a.appliedDelta === b.appliedDelta && a.cappedPoints === b.cappedPoints
    && a.wasPromotionGame === b.wasPromotionGame && a.promotionKind === b.promotionKind && a.requiredFinish === b.requiredFinish
    && a.promotionUnlocked === b.promotionUnlocked && a.promoted === b.promoted
    && a.wasDemotionGame === b.wasDemotionGame && a.demotionUnlocked === b.demotionUnlocked && a.demoted === b.demoted;
}

/**
 * OFFLINE = UNRATED (owner 2026-09-28: "offline = unrated"). A lobby whose opponent seats are ALL generated
 * (fight-ledger keys `bot:<kind>:<hero>`) moves no rank. `submit-rating` answers such a request with no
 * settlement. No keys at all (a request queued before 2026-09-22) is unknown, and settles as before. Client
 * copy: `allFightKeysGenerated` in `packages/sim/src/lobby/fightLedger.ts`.
 */
export const isGeneratedSeatKey = (key: string): boolean => key.startsWith('bot:');
export function allSeatsGenerated(keys: readonly string[] | null | undefined): boolean {
  return !!keys && keys.length > 0 && keys.every(isGeneratedSeatKey);
}
