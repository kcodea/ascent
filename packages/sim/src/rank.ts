/**
 * MMR LADDER — the ladder's rules, as one pure, deterministic resolver (owner decisions 2026-11-28, replacing
 * the 2026-09-20 medal-gate ladder).
 *
 * Owner 2026-11-28: "There will no longer be promotion games, and instead we will have every rank be equivalent
 * to 1000 MMR … we're going to change our divisions to have 4 divisions per rank so that they can cleanly happen
 * at the 250 MMR mark. There is no padding or floor for any of the ranks."
 *
 *   • ONE NUMBER. A player's standing is their MMR, `250 × divisionIndex + points`. Six medals × four divisions =
 *     24 divisions (index 0 = Bronze I … 23 = Ascendant IV), each 250 MMR wide, so every medal is 1000 MMR:
 *     Bronze 0–999, Silver 1000–1999, Gold 2000–2999, Platinum 3000–3999, Diamond 4000–4999, Ascendant 5000+.
 *   • THE AWARD DEPENDS ON THE MEDAL YOU STARTED THE GAME IN (`placementAwardsByMedal`). Owner: Bronze +100 for
 *     1st / −60 for 8th, Silver +90 / −70, Gold +80 / −80, Platinum +70 / −90, Diamond +60 / −100, Ascendant
 *     +50 / −110. 2nd to 7th (owner retune 2026-12-05, R-RANK-MMR-01 amended): the top half pays 1.0 / 0.5 / 0.25 / 0.15
 *     of the 1st value, the bottom half costs 0.15 / 0.4 / 0.7 / 1.0 of the 8th value, rounded half away from
 *     zero, EXCEPT Ascendant's 4th to 7th, which the owner set by hand: +3 / −24 / −56 / −90.
 *   • NO GATES, NO PADDING. No promotion games, no demotion games, no landing cushion: crossing a 250 line moves
 *     the division immediately, either way (a Diamond I player who loses can drop straight back to Platinum IV).
 *     The only floor is 0 MMR at Bronze I. Ascendant IV is uncapped upward.
 *   • NO LOBBY-STRENGTH BONUS (owner 2026-11-28: removed). The lobby strength is still computed and recorded
 *     on the result for display; it never moves MMR.
 *   • No multi-division jumps are possible (the largest award, 110, is under a division's 250), `highest`
 *     never decreases.
 *
 * The 2026-09-20 → 2026-11-28 ladder (rules version 1: 18 × 100-point divisions with gates) survives only as
 * `RANK_RULES_V1`, so a stored v1 result still LABELS correctly (`rankRulesFor(result.rulesVersion)`); it is never
 * resolved again. Existing v1 standings were converted in place (`convertV1Position`: MMR = round(v1 scalar ×
 * 10 / 3), i.e. the same fraction of the way through the same medal).
 *
 * The SERVER is the authority: `supabase/functions/_shared/lobbyRating.ts` (TypeScript, what the Edge Function
 * and the Versus Worker check against) and the `settle_rank` / `settle_duos_rank` plpgsql functions (what
 * actually writes) mirror these rules; `packages/ui/src/lobbyRatingParity.test.ts` drives the same fixtures
 * through this file and the shared TS mirror. Change the rules in ALL of them and bump `rulesVersion`.
 *
 * Pure and side-effect-free: no storage, no `Math.random`, no clock. `resolveRank` throws on an invalid
 * placement or position (callers validate at the boundary — the Edge Function and the SQL both reject first).
 */

// ── Rules (one config object) ─────────────────────────────────────────────────────────────────────────────

export const RANK_MEDALS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Ascendant'] as const;
export type RankMedal = (typeof RANK_MEDALS)[number];

export interface RankRules {
  /** Bumped whenever ANY number below changes. The client sends it with every submission and the server
   *  rejects a mismatch (`unsupported_rules`) rather than settling a game under rules the client didn't show. */
  readonly rulesVersion: number;
  /** Medal names, lowest first. */
  readonly medals: readonly RankMedal[];
  /** Divisions per medal (I → IV, ascending). */
  readonly divisionsPerMedal: number;
  /** MMR per division. */
  readonly divisionPoints: number;
  /** MMR by final placement for a game STARTED in each medal: `[medalIndex][placement − 1]`. */
  readonly placementAwardsByMedal: readonly (readonly number[])[];
  /** True only for a retired ladder kept so stored results still label correctly. `resolveRank` refuses it. */
  readonly legacy?: boolean;
}

const freezeTable = (rows: number[][]): readonly (readonly number[])[] => Object.freeze(rows.map((r) => Object.freeze(r)));

export const RANK_RULES: RankRules = Object.freeze({
  rulesVersion: 2,
  medals: RANK_MEDALS,
  divisionsPerMedal: 4,
  divisionPoints: 250,
  placementAwardsByMedal: freezeTable([
    [100, 50, 25, 15, -9, -24, -42, -60],   // Bronze
    [90, 45, 23, 14, -11, -28, -49, -70],   // Silver
    [80, 40, 20, 12, -12, -32, -56, -80],   // Gold
    [70, 35, 18, 11, -14, -36, -63, -90],   // Platinum
    [60, 30, 15, 9, -15, -40, -70, -100],   // Diamond
    [50, 25, 13, 3, -24, -56, -90, -110],   // Ascendant
  ]),
});

/**
 * RANKED DUOS: the same MMR ladder, owned by a TEAM (an unordered pair of accounts), over FOUR team places. The
 * table is the solo table averaged in pairs (1st+2nd, 3rd+4th, 5th+6th, 7th+8th), rounded half away from zero —
 * the rule Duos was built on (owner 2026-10-26: "+34/+11/-11/-34", the old solo table averaged in pairs), carried
 * onto the new tables 2026-11-28. Mirrored by `settle_duos_rank`.
 */
export const DUOS_RANK_RULES: RankRules = Object.freeze({
  rulesVersion: 2,
  medals: RANK_MEDALS,
  divisionsPerMedal: 4,
  divisionPoints: 250,
  placementAwardsByMedal: freezeTable([
    [75, 20, -17, -51],   // Bronze
    [68, 19, -20, -60],   // Silver
    [60, 16, -22, -68],   // Gold
    [53, 15, -25, -77],   // Platinum
    [45, 12, -28, -85],   // Diamond
    [38, 8, -40, -100],   // Ascendant
  ]),
});

/** RETIRED (2026-09-20 → 2026-11-28): 6 medals × 3 divisions × 100 points with promotion / demotion gates. Kept
 *  only so a stored rules-version-1 result labels as what the player saw then. Never resolved. */
export const RANK_RULES_V1: RankRules = Object.freeze({
  rulesVersion: 1,
  medals: RANK_MEDALS,
  divisionsPerMedal: 3,
  divisionPoints: 100,
  placementAwardsByMedal: freezeTable(RANK_MEDALS.map(() => [40, 28, 16, 6, -6, -16, -28, -40])),
  legacy: true,
});

/** The retired Duos ladder (four places, +34 / +11 / −11 / −34). Labels only. */
export const DUOS_RANK_RULES_V1: RankRules = Object.freeze({
  ...RANK_RULES_V1,
  placementAwardsByMedal: freezeTable(RANK_MEDALS.map(() => [34, 11, -11, -34])),
});

/** The rules a stored result / profile was settled under (anything below 2 is the retired gate ladder). */
export function rankRulesFor(rulesVersion: number, mode: 'solo' | 'duos' = 'solo'): RankRules {
  if (rulesVersion < 2) return mode === 'duos' ? DUOS_RANK_RULES_V1 : RANK_RULES_V1;
  return mode === 'duos' ? DUOS_RANK_RULES : RANK_RULES;
}

/** The ladder season: the INTERNAL counter, never shown to a player (they read {@link RANK_SEASON_NAME}). Season
 *  1 = the course-rating era, 2 = the numeric lobby ladder, 3 = medals (and, from 2026-11-28, the MMR ladder:
 *  standings were CONVERTED in place, not reset, so the season did not change), 4 = "Season 0 - Pre Alpha", the
 *  reset that shipped with Cascades (owner 2026-12-14), 5 = "Season 1", the reset that ships with its three locations
 *  (owner 2026-12-22: "we're going to wipe cascades snapshots and mmr with this release as well"). The server carries the same number (`rank_season()` in SQL,
 *  RANK_SEASON in supabase/functions/_shared/lobbyRating.ts) and refuses a submission from another season, so a
 *  build from before a reset cannot move a rank in the new one. Bumping it IS the reset: every reader treats a
 *  profile stamped with another season as a fresh Bronze I, 0 MMR start (R-RANK-SEASON-01). */
export const RANK_SEASON = 5;

/** The live season's name as players read it: the Leaderboard header and the Career rank card (owner 2026-12-14:
 *  "which should show in the leaderboard area"). It was "Season 0 - Pre Alpha" until Season 1. */
export const RANK_SEASON_NAME = 'Season 1';

/** Number of divisions under `rules` (24 by default). */
export const rankDivisionCount = (rules: RankRules = RANK_RULES): number => rules.medals.length * rules.divisionsPerMedal;
/** The uncapped top division's index (23 by default). */
export const rankTopDivision = (rules: RankRules = RANK_RULES): number => rankDivisionCount(rules) - 1;
/** MMR per medal (1000 by default). */
export const rankMedalPoints = (rules: RankRules = RANK_RULES): number => rules.divisionPoints * rules.divisionsPerMedal;

// ── State + result contracts ──────────────────────────────────────────────────────────────────────────────

export interface RankPosition {
  /** Integer 0 … `rankTopDivision()`. */
  divisionIndex: number;
  /** MMR into the division: 0 … `divisionPoints − 1` — uncapped only in the top division. */
  points: number;
  /** RETIRED with the gates (rules version 1 only): the armed demotion gate. Never set by the MMR ladder; still
   *  parsed so a stored v1 position reads. */
  demotionReady?: boolean;
}

/** The authoritative per-account ladder state. The server owns it; the client keeps a MIRROR and adopts the
 *  server's copy after every settlement (compare `revision` — a late, older answer must never roll back a
 *  newer one). */
export interface RankedProfile {
  seasonId: number;
  rulesVersion: number;
  /** Monotonic per account: +1 per settled game. */
  revision: number;
  position: RankPosition;
  /** Career best this season by `compareRank`. Never decreases. */
  highest: RankPosition;
}

/** RETIRED (rules version 1): which gate a promotion game was played at. Always null under the MMR ladder. */
export type PromotionKind = 'division' | 'medal' | null;

/** The immutable record of ONE settled game — what the post-game screen animates and what history keeps.
 *  Never recomputed from later rules: it is written once by the server and stored verbatim. Read it with
 *  `rankRulesFor(result.rulesVersion)`. */
export interface RankResult {
  runId: string;
  seasonId: number;
  rulesVersion: number;
  revisionBefore: number;
  revisionAfter: number;
  /** Final lobby placement, 1–8 (1–4 for Duos). */
  placement: number;
  before: RankPosition;
  after: RankPosition;
  /** The placement's table award for the medal the game started in, before the Bronze I floor. */
  baseDelta: number;
  /** RETIRED (rules version 1's lobby-strength bonus). Always 0 under the MMR ladder; a v1 row keeps its value. */
  strengthBonus: number;
  /** The lobby strength the server computed at settle time (0 to 100), when it had the seat keys; null
   *  otherwise. Display only — it never moves MMR. */
  lobbyStrength: number | null;
  /** What actually moved: `rankScalar(after) − rankScalar(before)`. THIS is the number to show. */
  appliedDelta: number;
  /** MMR of the award that did NOT apply: only a loss absorbed by the 0 floor at Bronze I under the MMR ladder.
   *  Always ≥ 0. */
  cappedPoints: number;
  /** RETIRED gate fields (rules version 1). Always false / null under the MMR ladder; a v1 row keeps them. */
  wasPromotionGame: boolean;
  promotionKind: PromotionKind;
  requiredFinish: number | null;
  promotionUnlocked: boolean;
  wasDemotionGame: boolean;
  demotionUnlocked: boolean;
  /** The game crossed a division line upward / downward. */
  promoted: boolean;
  demoted: boolean;
  /** The career best after this game — for the profile the client adopts. */
  highestAfter: RankPosition;
}

/** `resolveRank`'s output: the position-level half of a `RankResult` (everything except run/season/revision
 *  bookkeeping, which `settleRank` adds). */
export type RankOutcome = Omit<RankResult, 'runId' | 'seasonId' | 'rulesVersion' | 'revisionBefore' | 'revisionAfter' | 'highestAfter'>;

// ── Helpers ───────────────────────────────────────────────────────────────────────────────────────────────

const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const;

/** The medal index (0 = Bronze … 5 = Ascendant) a division index belongs to. */
export function medalIndexOf(divisionIndex: number, rules: RankRules = RANK_RULES): number {
  return Math.floor(clampDivision(divisionIndex, rules) / rules.divisionsPerMedal);
}

/** The medal a division index belongs to ("Gold" for 8–11). */
export function medalOf(divisionIndex: number, rules: RankRules = RANK_RULES): RankMedal {
  return rules.medals[medalIndexOf(divisionIndex, rules)]!;
}

/** The division's numeral WITHIN its medal: 1 (I, the lowest) → 4 (IV, the highest). The numerals ASCEND with
 *  the climb (owner 2026-09-22): Bronze I → Bronze IV → Silver I. */
export function divisionTierOf(divisionIndex: number, rules: RankRules = RANK_RULES): number {
  return (clampDivision(divisionIndex, rules) % rules.divisionsPerMedal) + 1;
}

/** "Gold II" — the ONE label mapping every surface (title, results, Career, Rankings) must share. Accepts a
 *  position or a bare division index. */
export function rankLabel(pos: RankPosition | number, rules: RankRules = RANK_RULES): string {
  const index = typeof pos === 'number' ? pos : pos.divisionIndex;
  return `${medalOf(index, rules)} ${ROMAN[divisionTierOf(index, rules) - 1] ?? String(divisionTierOf(index, rules))}`;
}

/** The player's MMR: `divisionPoints × divisionIndex + points`. Under the MMR ladder this IS the standing (it
 *  orders exactly like `compareRank`); `profile.rating` carries it. */
export function rankScalar(pos: RankPosition, rules: RankRules = RANK_RULES): number {
  return rules.divisionPoints * pos.divisionIndex + pos.points;
}

/** The position at `mmr` (floored at 0; the top division absorbs everything above its line). */
export function positionFromMmr(mmr: number, rules: RankRules = RANK_RULES): RankPosition {
  const m = Math.max(0, Math.floor(mmr));
  const divisionIndex = Math.min(rankTopDivision(rules), Math.floor(m / rules.divisionPoints));
  return { divisionIndex, points: m - rules.divisionPoints * divisionIndex, demotionReady: false };
}

/** Ordering: division first, then points. Negative when `a` is lower than `b`, 0 when equal. */
export function compareRank(a: RankPosition, b: RankPosition): number {
  return a.divisionIndex !== b.divisionIndex ? a.divisionIndex - b.divisionIndex : a.points - b.points;
}

/** The placement table for a game started at `pos`. */
export function placementAwardsAt(pos: RankPosition | number, rules: RankRules = RANK_RULES): readonly number[] {
  const index = typeof pos === 'number' ? pos : pos.divisionIndex;
  return rules.placementAwardsByMedal[medalIndexOf(index, rules)]!;
}

/** RETIRED gate helpers: always false under the MMR ladder (kept for stored v1 results and old call sites). */
export function isPromotionReady(_pos: RankPosition, _rules: RankRules = RANK_RULES): boolean { return false; }
export function isDemotionReady(pos: RankPosition): boolean { return pos.demotionReady === true; }

/**
 * The one-time v1 → v2 conversion (owner 2026-11-28: "convert in place"). A v1 standing is `100 × division +
 * points` over 300 points per medal; the same fraction of the way through the same medal under 1000 per medal is
 * `round(v1 scalar × 10 / 3)` (Gold II 50/100 = v1 750 → 2500 MMR, the middle of Gold). The SQL migration applies
 * the same formula to every stored profile; this copy pins it.
 */
export function convertV1Position(v1: RankPosition, rules: RankRules = RANK_RULES): RankPosition {
  const v1Scalar = RANK_RULES_V1.divisionPoints * v1.divisionIndex + v1.points;
  return positionFromMmr(Math.round((v1Scalar * rankMedalPoints(rules)) / rankMedalPoints(RANK_RULES_V1)), rules);
}

export const initialRankPosition = (): RankPosition => ({ divisionIndex: 0, points: 0, demotionReady: false });

/** A fresh season-start profile: Bronze I 0 MMR, revision 0. */
export function initialRankedProfile(seasonId: number = RANK_SEASON, rules: RankRules = RANK_RULES): RankedProfile {
  return { seasonId, rulesVersion: rules.rulesVersion, revision: 0, position: initialRankPosition(), highest: initialRankPosition() };
}

/** Structural check for a persisted/remote position (integers, in range; the top division is uncapped). Under
 *  the retired v1 rules a division may sit at exactly `divisionPoints` (the old promotion gate). */
export function isRankPosition(x: unknown, rules: RankRules = RANK_RULES): x is RankPosition {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  const d = o.divisionIndex;
  const p = o.points;
  if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > rankTopDivision(rules)) return false;
  if (typeof p !== 'number' || !Number.isInteger(p) || p < 0) return false;
  const maxBelowTop = rules.legacy ? rules.divisionPoints : rules.divisionPoints - 1;
  if (d < rankTopDivision(rules) && p > maxBelowTop) return false;
  const r = o.demotionReady;
  if (r !== undefined && typeof r !== 'boolean') return false;
  // v1 only: the flag may only be armed at 0 points above Bronze I. The MMR ladder never arms it.
  if (r === true && !(rules.legacy && d > 0 && p === 0)) return false;
  return true;
}

/** Structural check for a persisted/remote ranked profile. */
export function isRankedProfile(x: unknown, rules: RankRules = RANK_RULES): x is RankedProfile {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return Number.isInteger(o.seasonId) && Number.isInteger(o.rulesVersion) && Number.isInteger(o.revision)
    && (o.revision as number) >= 0 && isRankPosition(o.position, rules) && isRankPosition(o.highest, rules);
}

function clampDivision(i: number, rules: RankRules): number {
  return Math.min(rankTopDivision(rules), Math.max(0, Math.floor(i)));
}

function assertPlacement(placement: number, rules: RankRules): void {
  const places = rules.placementAwardsByMedal[0]!.length;
  if (!Number.isInteger(placement) || placement < 1 || placement > places) {
    throw new RangeError(`rank: placement must be an integer 1–${places}, got ${String(placement)}`);
  }
}

function assertPosition(pos: RankPosition, rules: RankRules): void {
  if (!isRankPosition(pos, rules)) throw new RangeError(`rank: invalid position ${JSON.stringify(pos)}`);
}

// ── The resolver ──────────────────────────────────────────────────────────────────────────────────────────

/**
 * Resolve ONE rated game from a position. Pure; identical on the client and (by parity test) the server.
 *
 *   1. Invalid placement / position / a legacy rules object → throw (the boundaries reject before this runs).
 *   2. The award is `placementAwardsByMedal[medal the game STARTED in][placement − 1]`.
 *   3. MMR after = max(0, MMR before + award); the position is re-derived from it (a 250 line crossed either way
 *      moves the division at once — no gates, no padding). The only absorbed loss is at the 0 floor.
 */
export function resolveRank(before: RankPosition, placement: number, rules: RankRules = RANK_RULES, strength: { lobbyStrength?: number | null } = {}): RankOutcome {
  if (rules.legacy) throw new RangeError('rank: the retired v1 ladder is never resolved');
  assertPlacement(placement, rules);
  assertPosition(before, rules);
  const start: RankPosition = { divisionIndex: before.divisionIndex, points: before.points, demotionReady: false };
  const baseDelta = placementAwardsAt(start, rules)[placement - 1]!;
  const mmrBefore = rankScalar(start, rules);
  const after = positionFromMmr(mmrBefore + baseDelta, rules);
  const appliedDelta = rankScalar(after, rules) - mmrBefore;
  return {
    placement, before: start, after,
    baseDelta, strengthBonus: 0, lobbyStrength: strength.lobbyStrength ?? null,
    appliedDelta, cappedPoints: Math.max(0, Math.abs(baseDelta) - Math.abs(appliedDelta)),
    wasPromotionGame: false, promotionKind: null, requiredFinish: null, promotionUnlocked: false,
    wasDemotionGame: false, demotionUnlocked: false,
    promoted: after.divisionIndex > start.divisionIndex,
    demoted: after.divisionIndex < start.divisionIndex,
  };
}

/**
 * Settle a game against a whole profile: the resolver plus the bookkeeping (run identity, season, revision,
 * career-best). Returns the immutable result AND the next profile. This is the shape the server's
 * `settle_rank` writes and returns; the client never applies it locally as authority — it adopts the server's
 * copy — but the same function gives tests, tools and a "what would this finish do" preview one truth.
 */
export function settleRank(
  profile: RankedProfile, placement: number, runId: string, rules: RankRules = RANK_RULES,
  strength: { lobbyStrength?: number | null } = {},
): { result: RankResult; profile: RankedProfile } {
  const outcome = resolveRank(profile.position, placement, rules, strength);
  const highestAfter: RankPosition = compareRank(outcome.after, profile.highest) > 0
    ? { divisionIndex: outcome.after.divisionIndex, points: outcome.after.points, demotionReady: false }
    : { divisionIndex: profile.highest.divisionIndex, points: profile.highest.points, demotionReady: false };
  const result: RankResult = {
    runId, seasonId: profile.seasonId, rulesVersion: rules.rulesVersion,
    revisionBefore: profile.revision, revisionAfter: profile.revision + 1,
    ...outcome,
    highestAfter,
  };
  return {
    result,
    profile: {
      seasonId: profile.seasonId, rulesVersion: rules.rulesVersion, revision: result.revisionAfter,
      position: { ...outcome.after }, highest: highestAfter,
    },
  };
}

/** The identity a rated run submits under: its persisted `runId` (a UUID minted at creation since medals)
 *  or, for older saved games, `String(seed)` — the pre-medal dedupe key, kept so a save from before medals
 *  settles under the id it would always have used. Never regenerated at submit time. */
export function rankedRunIdOf(run: { runId?: string; seed: number }): string {
  return run.runId ?? String(run.seed);
}

/** Parse a `RankPosition` out of an unknown value (a server row / JSON), or null. */
export function parseRankPosition(x: unknown, rules: RankRules = RANK_RULES): RankPosition | null {
  return isRankPosition(x, rules) ? { divisionIndex: x.divisionIndex, points: x.points, demotionReady: x.demotionReady === true } : null;
}

/** Parse a `RankResult` out of an unknown value (the Edge Function's JSON), or null when malformed. The
 *  positions are validated against the rules the row says it was settled under (`rankRulesFor`), so a stored v1
 *  row still parses. `rules` is the CURRENT ladder for the mode (solo by default). */
export function parseRankResult(x: unknown, rules: RankRules = RANK_RULES): RankResult | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (!Number.isInteger(o.rulesVersion)) return null;
  const rowRules = (o.rulesVersion as number) < 2 ? rankRulesFor(o.rulesVersion as number, rules.placementAwardsByMedal[0]!.length === 4 ? 'duos' : 'solo') : rules;
  const before = parseRankPosition(o.before, rowRules);
  const after = parseRankPosition(o.after, rowRules);
  const highestAfter = parseRankPosition(o.highestAfter, rowRules);
  if (!before || !after || !highestAfter) return null;
  if (typeof o.runId !== 'string' || !Number.isInteger(o.placement) || !Number.isInteger(o.seasonId)) return null;
  if (!Number.isInteger(o.revisionBefore) || !Number.isInteger(o.revisionAfter)) return null;
  if (!Number.isInteger(o.baseDelta) || !Number.isInteger(o.appliedDelta) || !Number.isInteger(o.cappedPoints)) return null;
  const kind = o.promotionKind === 'division' || o.promotionKind === 'medal' ? o.promotionKind : null;
  // Pre-bonus rows carry neither key: the bonus reads 0 and the strength null (never fabricated).
  const strengthBonus = Number.isInteger(o.strengthBonus) && (o.strengthBonus as number) >= 0 ? (o.strengthBonus as number) : 0;
  const lobbyStrength = typeof o.lobbyStrength === 'number' && Number.isFinite(o.lobbyStrength) ? o.lobbyStrength : null;
  return {
    runId: o.runId, seasonId: o.seasonId as number, rulesVersion: o.rulesVersion as number,
    revisionBefore: o.revisionBefore as number, revisionAfter: o.revisionAfter as number,
    placement: o.placement as number, before, after,
    baseDelta: o.baseDelta as number, strengthBonus, lobbyStrength, appliedDelta: o.appliedDelta as number, cappedPoints: o.cappedPoints as number,
    wasPromotionGame: o.wasPromotionGame === true, promotionKind: kind,
    requiredFinish: Number.isInteger(o.requiredFinish) ? (o.requiredFinish as number) : null,
    promotionUnlocked: o.promotionUnlocked === true, promoted: o.promoted === true,
    wasDemotionGame: o.wasDemotionGame === true, demotionUnlocked: o.demotionUnlocked === true, demoted: o.demoted === true,
    highestAfter,
  };
}

/** Parse a `RankedProfile` out of an unknown value, or null when malformed. A profile still on the retired v1
 *  ladder (a mirror cached before the conversion) is converted the way the server converted it. */
export function parseRankedProfile(x: unknown, rules: RankRules = RANK_RULES): RankedProfile | null {
  if (!x || typeof x !== 'object') return null;
  const version = (x as Record<string, unknown>).rulesVersion;
  const legacy = Number.isInteger(version) && (version as number) < 2;
  const readRules = legacy ? rankRulesFor(version as number) : rules;
  if (!isRankedProfile(x, readRules)) return null;
  const position = parseRankPosition(x.position, readRules);
  const highest = parseRankPosition(x.highest, readRules);
  if (!position || !highest) return null;
  if (legacy) {
    return {
      seasonId: x.seasonId, rulesVersion: rules.rulesVersion, revision: x.revision,
      position: convertV1Position(position, rules), highest: convertV1Position(highest, rules),
    };
  }
  return {
    seasonId: x.seasonId, rulesVersion: x.rulesVersion, revision: x.revision,
    position, highest: { divisionIndex: highest.divisionIndex, points: highest.points, demotionReady: false },
  };
}
