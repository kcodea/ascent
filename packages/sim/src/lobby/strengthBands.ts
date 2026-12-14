import { medalOf, type RankMedal } from '../rank';
import { MAX_SEATS_PER_PLAYER_SHORT } from './seatCap';
import type { PracticeRank } from '../state';

/**
 * MATCHMAKING BANDS BY RANK (owner design 2026-09-30, R-LOBBY-09): "serve for example 0-30 for bronze, 10-40 in
 * silver, 20-65 in gold, and then uncap plat". A band is a range of RUN strength percentiles (1-100, see
 * `boardStrength.ts`); a lobby's recorded seats are drawn uniformly at random from the runs inside it, so the
 * early ranks meet weaker boards and are easier to climb. Every division of a medal shares the medal's band.
 *
 * The upper ranks (owner 2026-09-30: "maybe plat should be 50 and then diamond is like 55 average and ascendant is 60
 * average? i dont want every game to just be insanely sweaty and unwinnable"): Platinum drew from everyone (average
 * ~50), Diamond from 10-100 (average ~55), Ascendant from 20-100 (average ~60). Since the split bands (2026-10-06,
 * "Open from Platinum", below) all three draw from everyone. (From 2026-10-03 to 2026-10-06 the bands were retuned for
 * the final-board strength scale -- Gold 15-65, Platinum 15-100, Diamond 25-100, Ascendant 35-100 -- and went back
 * with the weighted strength when the owner reverted it, R-LOBBY-12.)
 *
 * - A run with no strength yet (not scored, not backfilled) is IN every band, so nothing changes until the
 *   scores exist.
 * - When a band cannot fill the table, it widens by `BAND_WIDEN_STEP` on each capped side, step by step, until it
 *   is uncapped; only then do generated seats fill what is left (`bandSteps`). A floor-only band would widen by
 *   lowering its floor.
 * - The tutorial and Ascendant have no band (Platinum and Diamond had none either until 2026-11-17: see PLATINUM AND
 *   DIAMOND CAPS below). Practice has none either unless the player picks
 *   an Opponent Rank on its setup screen (2026-10-13, `practiceStrengthBand` below): it then draws that medal's band.
 *
 * Shaped for a second pool later (owner: "dont worry about the ancients and plat separation just yet"): the band
 * is one input to selection, next to the pool id the server sample takes (`pool_runs_sample(p_pool)`).
 *
 * SPLIT EARLY / LATE BANDS (owner design 2026-10-06, R-LOBBY-13): "perhaps we have multiple ratings like the weighted
 * system / and we lean into those different ratings depending on the rank / and then open it up to anything goes
 * after a certain rank / ... for bronze we should have a near 100% focus on making sure that the early board strength
 * stat is 0-20 or w/e / then silver is like 10-30 with an 80% weight / etc / then gold is 10-50 with 60% weight", then
 * "Blend, then band" and "Open from Platinum". Each band now carries the EARLY weight of the score it filters: a run's
 * score for the medal is `earlyWeight x EARLY + (1 - earlyWeight) x LATE` (`matchScoreOf`, EARLY alone when the run
 * has no round 10+), and the band's min/max apply to that score. Platinum, Diamond and Ascendant have no band.
 * (Before: the bands filtered the weighted run strength directly; Bronze 0-30, Silver 10-40, Gold 20-65, Platinum
 * none, Diamond 10-100, Ascendant 20-100.)
 *
 * OVERALL STRENGTH CAPS (owner 2026-10-09, R-LOBBY-15): "we want to add overall board strength caps on TOP of the
 * existing early rating strength matching. if a boards overall strength is over 40, it should n ever be in bronze. if a
 * boards overall stength is over 60 it should never be in silver. if a boards overall strength is over 75 it should
 * never be in gold. from there, theres no additional cap". A band may also carry `overallCap`: a run whose WEIGHTED
 * strength (`pool_runs.strength`, the "Game strength" number, not the early/late blend) is above it is never seated in
 * that medal's lobby, whatever its match score. Bronze 40, Silver 60, Gold 75; exactly the cap is allowed. The cap is
 * HARD: widening (`widenBand`) moves only min/max and carries the cap along, so the last widening step of a capped band
 * is the cap alone (`{ min: 0, max: 100, overallCap }`), never null. An unscored run stays inside.
 *
 * THE PEAK CAP (owner 2026-11-16, asked which peak caps Bronze, Silver and Gold get after the v2 measurement: "90 for
 * all"; R-LOBBY-21). A run's PEAK is its best REAL board from round 4 on, as a percentile (`runPeakOf`,
 * `pool_runs.strength_peak`). A band may carry `peakCap`: a run whose peak is above it is never seated in that medal's
 * lobby, however ordinary the rest of that game was (one runaway board is what a new player remembers). Bronze, Silver
 * and Gold: 90; exactly the cap is allowed. It is HARD exactly like the overall cap: every widening step carries it,
 * and a capped band's last step is its caps alone, never null. The peak counts from round 4 since 2026-11-17 (owner:
 * "best board should not include win rates for boards on rounds 1, 2, or 3"; `PEAK_FROM_ROUND`).
 *
 * PLATINUM AND DIAMOND CAPS (owner 2026-11-17, R-LOBBY-22: "i want to make some differentiation between plat diamond
 * and ascendant. can we cap game strength boards in plat to 80, and diamond boards to 90? then ascendant is fully
 * open?", and asked which number the cap reads: "Game strength (overall cap)"). Platinum and Diamond are now bands
 * that carry ONLY an overall cap: `{ min: 0, max: 100, overallCap }`, no early weight, no floor and no peak cap. A run
 * whose weighted strength is over 80 is never seated in a Platinum lobby, over 90 never in a Diamond lobby; exactly
 * the cap is allowed. Being bands, they also leave an unscored run out (R-LOBBY-20), and a cap alone has nothing to
 * widen: a table the capped runs cannot fill takes generated seats. Ascendant has no band: the whole pool.
 *
 * THE ROUND SCORE CAPS (owner 2026-12-01, R-LOBBY-23: "And then we will use these two scores to redo matchmaking ranks
 * bronze through ascendant", then "use this draft" of the table below). A recorded game now carries the two numbers
 * the recap shows: its MID GAME STRENGTH (the average of its round 7, 8 and 9 boards' fights won or tied out of 100
 * against 100 random boards of the same round) and its FINAL BOARD STRENGTH (the same count for its last board, or its
 * round 15 board when it went past round 15); `runRoundScoresOf` (boardStrength.ts) is the definition and
 * `pool_runs.strength_mid` / `strength_final` the stored numbers. A band carries a `midCap` and a `finalCap`, and a
 * game WITH a Final Board Strength is judged by those two ALONE: over either cap it is never seated in that medal's
 * lobby (exactly the cap is in), under both it is in, whatever its older ratings say.
 *
 *     Bronze 40 / 40   Silver 55 / 55   Gold 70 / 70   Platinum 80 / 85   Diamond 90 / 95   Ascendant: no limit
 *
 * - There is no floor: every medal can meet the weakest games.
 * - A game that ended before round 9 has no Mid Game Strength and is judged on its Final Board Strength alone.
 * - The caps are HARD, like the overall and peak caps: no widening step moves them, and a table the capped games
 *   cannot fill takes generated seats.
 * - A game with NO Final Board Strength yet (uploaded by a version from before the round scores, or not yet
 *   re-scored after the round sets were redrawn) is judged by the EARLIER limits (the score band, the overall cap and
 *   the peak cap, all still on the band), so no version mix leaves a game unjudged or empties a table. Once every live
 *   game carries its round scores those earlier limits decide nothing.
 */
export interface StrengthBand {
  min: number;
  max: number;
  /** The EARLY weight, 0..1, of the score this band filters (R-LOBBY-13). Absent = the band filters the run's weighted
   *  strength itself (a band saved before the split, e.g. in an older lobby's `poolAtStart`). */
  earlyWeight?: number;
  /** The OVERALL cap (R-LOBBY-15): a run whose weighted `strength` is above it is outside the band, at every widening
   *  step (the cap never widens). Absent = no cap (a band saved before 2026-10-09). */
  overallCap?: number;
  /** The PEAK cap (R-LOBBY-21): a run whose best real board from round 4 on ranks above it is outside the band, at
   *  every widening step (the cap never widens). Absent = no cap (Platinum up, and a band saved before 2026-11-17). */
  peakCap?: number;
  /** The MID GAME cap (R-LOBBY-23): a run whose Mid Game Strength is above it is outside the band (the cap never
   *  widens). Read only for a run that has a Final Board Strength (`runJudgedByRoundScores`). Absent = no cap (a band
   *  saved before 2026-12-01). */
  midCap?: number;
  /** The FINAL BOARD cap (R-LOBBY-23): a run whose Final Board Strength is above it is outside the band (the cap never
   *  widens). Absent = no cap (a band saved before 2026-12-01). */
  finalCap?: number;
}

/** A run's ratings as the pool delivers them: the weighted `strength` (R-LOBBY-12, what "Game strength" shows) and the
 *  EARLY / LATE ratings (R-LOBBY-13). Absent / null = not known or not scored. */
export interface RunStrengths { strength?: number | null; early?: number | null; late?: number | null;
  /** The run's PEAK (`pool_runs.strength_peak`): its best real board percentile from round 4 on. Absent / null = not
   *  delivered (a server, hub or cache from before the peak SQL). */
  peak?: number | null;
  /** The run's MID GAME STRENGTH (`pool_runs.strength_mid`, 0..100, R-LOBBY-23). Null on a run that ended before
   *  round 9; absent / null too when the run has no round scores. */
  mid?: number | null;
  /** The run's FINAL BOARD STRENGTH (`pool_runs.strength_final`, 0..100, R-LOBBY-23). Absent / null = the run has no
   *  round scores (or a server, hub or cache from before the round score SQL): the earlier limits judge it. */
  final?: number | null }

const finiteOrNull = (v: number | null | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The early weight as whole percent, clamped to 0..100 (so the blend is exact integer arithmetic). */
export const earlyWeightPct = (weight: number): number => Math.min(100, Math.max(0, Math.round(weight * 100)));

/** A run's match score for a rank TIMES 100, in exact integers (see `matchScoreOf`), so a band check never rounds
 *  differently from the SQL's exact numeric. Null = unscored. */
export function matchScore100(run: RunStrengths, weight: number | null | undefined): number | null {
  const strength = finiteOrNull(run.strength);
  if (weight === null || weight === undefined || !Number.isFinite(weight)) return strength === null ? null : strength * 100;
  const early = finiteOrNull(run.early);
  const late = finiteOrNull(run.late);
  const w = earlyWeightPct(weight);
  if (early !== null && late !== null) return w * early + (100 - w) * late;
  if (early !== null) return early * 100;
  if (late !== null) return late * 100;
  return strength === null ? null : strength * 100;
}

/**
 * A run's MATCH SCORE for a rank (owner design 2026-10-06, R-LOBBY-13: "Blend, then band"):
 * `weight x EARLY + (1 - weight) x LATE`. When LATE is null (the run ended before round 10) it is EARLY (and LATE alone
 * when only LATE exists). Without either rating it falls back to the run's weighted `strength` (a run delivered by a
 * server or a cache from before the early/late SQL), and is null when that is missing too: an unscored run, inside
 * every band. With no weight (a band from before R-LOBBY-13) it is the weighted `strength` itself.
 * SQL twin: `pool_match_score` (supabase/migrations/2026-10-06-early-late-strength.sql), parity-tested.
 */
export function matchScoreOf(run: RunStrengths, weight: number | null | undefined): number | null {
  const s = matchScore100(run, weight);
  return s === null ? null : s / 100;
}

export const STRENGTH_BANDS: Readonly<Record<RankMedal, StrengthBand | null>> = Object.freeze({
  Bronze: { min: 0, max: 20, earlyWeight: 1, overallCap: 40, peakCap: 90, midCap: 40, finalCap: 40 },
  Silver: { min: 10, max: 30, earlyWeight: 0.8, overallCap: 60, peakCap: 90, midCap: 55, finalCap: 55 },
  Gold: { min: 10, max: 50, earlyWeight: 0.6, overallCap: 75, peakCap: 90, midCap: 70, finalCap: 70 },
  Platinum: { min: 0, max: 100, overallCap: 80, midCap: 80, finalCap: 85 },
  Diamond: { min: 0, max: 100, overallCap: 90, midCap: 90, finalCap: 95 },
  Ascendant: null,
});

/** One band as a label: `"10-30"`, with the early weight as `/e80`, the overall cap as `/c60`, the peak cap as
 *  `/p90`, the Mid Game cap as `/m40` and the Final Board cap as `/f40` when it has them; `"*"` = uncapped. */
export const bandVersionLabel = (b: StrengthBand | null | undefined): string =>
  (b ? `${b.min}-${b.max}${typeof b.earlyWeight === 'number' ? `/e${earlyWeightPct(b.earlyWeight)}` : ''}${typeof b.overallCap === 'number' ? `/c${b.overallCap}` : ''}${typeof b.peakCap === 'number' ? `/p${b.peakCap}` : ''}${typeof b.midCap === 'number' ? `/m${b.midCap}` : ''}${typeof b.finalCap === 'number' ? `/f${b.finalCap}` : ''}` : '*');

/** The band TABLE as a version string, read off `STRENGTH_BANDS` itself (2026-10-03, the Balance Report regime
 *  stamp): `"B0-20/e100/c40/p90/m40/f40 S10-30/e80/c60/p90/m55/f55 G10-50/e60/c75/p90/m70/f70 P0-100/c80/m80/f85 D0-100/c90/m90/f95 A*"` today (`*` = an uncapped null band, `/eN` = the
 *  early weight in percent, `/cN` = the overall cap, R-LOBBY-15, `/pN` = the peak cap, R-LOBBY-21, `/mN` and `/fN` =
 *  the Mid Game and Final Board caps, R-LOBBY-23). Any threshold or weight change changes the string, so a run stamped with it names the exact bands it
 *  was matched under, with no version number to forget. */
export const STRENGTH_BANDS_VERSION: string = (Object.entries(STRENGTH_BANDS) as [RankMedal, StrengthBand | null][])
  .map(([medal, b]) => `${medal.charAt(0)}${bandVersionLabel(b)}`)
  .join(' ');

/** Percentile points a band gains on each capped side per widening step. */
export const BAND_WIDEN_STEP = 10;

/** The band for a ladder position (by division index). Null = uncapped. */
export function strengthBandForDivision(divisionIndex: number): StrengthBand | null {
  const b = STRENGTH_BANDS[medalOf(divisionIndex)];
  return b ? { ...b } : null;
}

/**
 * PRACTICE "OPPONENT RANK" (owner 2026-10-13, R-PRACTICE-RANK-01): "when playing in practice mode, can we add an option
 * to select what rank the snapshots they face are in? this should be exactly what is already in place with what
 * snapshots a bronze vs silver vs gold player can face", then "we'd just add buttons that says All Ranks, Bronze,
 * Silver, Gold, Platinum". The choices in the order the row shows them.
 */
export const PRACTICE_RANKS: readonly PracticeRank[] = Object.freeze(['all', 'bronze', 'silver', 'gold', 'platinum'] as const);

const PRACTICE_RANK_MEDAL: Readonly<Record<Exclude<PracticeRank, 'all'>, RankMedal>> = Object.freeze({
  bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum',
});

/** A stored Practice rank, healed: anything that is not one of the five choices (an older draft or run, which has
 *  none) reads as `all`. */
export function normalizePracticeRank(raw: unknown): PracticeRank {
  return typeof raw === 'string' && (PRACTICE_RANKS as readonly string[]).includes(raw) ? (raw as PracticeRank) : 'all';
}

/** The band a Practice game of this rank draws its recorded seats from: the medal's own entry of `STRENGTH_BANDS`,
 *  never a copy of its numbers, so a retune of the ranked bands retunes Practice with it. `all` (and anything
 *  unknown) is no band. Platinum is the overall cap of 80 since 2026-11-17 (R-LOBBY-22). */
export function practiceStrengthBand(rank: unknown): StrengthBand | null {
  const r = normalizePracticeRank(rank);
  if (r === 'all') return null;
  const b = STRENGTH_BANDS[PRACTICE_RANK_MEDAL[r]];
  return b ? { ...b } : null;
}

/** Is a SCORE inside the band? An unscored (null / undefined) score is inside every band; a null band holds
 *  everything. The score must already be the one the band filters (see `runInStrengthBand`). */
export function inStrengthBand(strength: number | null | undefined, band: StrengthBand | null): boolean {
  if (!band || typeof strength !== 'number' || !Number.isFinite(strength)) return true;
  return strength >= band.min && strength <= band.max;
}

/** Is a run's WEIGHTED strength at or under the band's overall cap (R-LOBBY-15)? True without a cap, and for an
 *  unscored run (no `strength`). Exactly the cap is under it ("over 40" is out, 40 is in). SQL twin: the
 *  `p_strength_cap` filter of `pool_runs_sample` (supabase/migrations/2026-10-09-strength-overall-caps.sql). */
export function runUnderOverallCap(run: Pick<RunStrengths, 'strength'>, band: StrengthBand | null | undefined): boolean {
  const cap = band?.overallCap;
  if (typeof cap !== 'number' || !Number.isFinite(cap)) return true;
  const strength = finiteOrNull(run.strength);
  return strength === null || strength <= cap;
}

/** Is a run's PEAK at or under the band's peak cap (R-LOBBY-21)? True without a cap. Exactly the cap is under it.
 *  A run with NO peak is under it: once the server has the peak SQL every scored run carries one (an unscored run is
 *  already outside every band, `runInStrengthBand`), so a missing peak means the row came from a server, hub or cache
 *  from before that SQL, where no run has one; refusing those would fill every Bronze, Silver and Gold table with
 *  generated seats. SQL twin: the `p_peak_cap` filter of `pool_runs__pick`
 *  (supabase/migrations/2026-11-24-strength-peak-cap.sql), where a null peak is always an unscored run. */
export function runUnderPeakCap(run: Pick<RunStrengths, 'peak'>, band: StrengthBand | null | undefined): boolean {
  const cap = band?.peakCap;
  if (typeof cap !== 'number' || !Number.isFinite(cap)) return true;
  const peak = finiteOrNull(run.peak);
  return peak === null || peak <= cap;
}

/** Does the band carry a round score cap (R-LOBBY-23)? */
export const hasRoundCaps = (band: StrengthBand | null | undefined): boolean =>
  typeof band?.midCap === 'number' || typeof band?.finalCap === 'number';

/** Is this run judged by the band's ROUND SCORE caps (R-LOBBY-23) instead of the earlier limits? Only when the band
 *  has such a cap AND the run carries a Final Board Strength: a run without one (uploaded before the round scores, or
 *  delivered by a server, hub or cache from before 2026-12-11-round-score-bands.sql) keeps the earlier limits. */
export function runJudgedByRoundScores(run: Pick<RunStrengths, 'final'>, band: StrengthBand | null | undefined): boolean {
  return hasRoundCaps(band) && finiteOrNull(run.final) !== null;
}

/** Is a run at or under the band's Mid Game and Final Board caps (R-LOBBY-23)? Exactly a cap is under it. A run with
 *  no Mid Game Strength (it ended before round 9) is judged on its Final Board Strength alone; a run with no Final
 *  Board Strength is not judged here at all (true: see `runJudgedByRoundScores`). SQL twin: the `case` at the head of
 *  the picking block of `pool_runs__pick` (supabase/migrations/2026-12-11-round-score-bands.sql). */
export function runUnderRoundCaps(run: Pick<RunStrengths, 'mid' | 'final'>, band: StrengthBand | null | undefined): boolean {
  const final = finiteOrNull(run.final);
  if (!band || final === null) return true;
  if (typeof band.finalCap === 'number' && Number.isFinite(band.finalCap) && final > band.finalCap) return false;
  const mid = finiteOrNull(run.mid);
  return !(typeof band.midCap === 'number' && Number.isFinite(band.midCap) && mid !== null && mid > band.midCap);
}

/** Is a run under every HARD cap of the band, the ones no widening step moves? The round score caps for a run they
 *  judge (R-LOBBY-23), otherwise the overall cap (R-LOBBY-15) and the peak cap (R-LOBBY-21). The pool fetch counts
 *  only these runs when it decides whether a band still has to widen. */
export function runUnderHardCaps(run: RunStrengths, band: StrengthBand | null | undefined): boolean {
  if (runJudgedByRoundScores(run, band)) return runUnderRoundCaps(run, band);
  return runUnderOverallCap(run, band) && runUnderPeakCap(run, band);
}

/** Is a RUN inside the band? A run with a Final Board Strength is judged by the band's Mid Game and Final Board caps
 *  ALONE (R-LOBBY-23, `runUnderRoundCaps`). Any other run keeps the earlier limits, as follows.
 *  Its weighted strength must be at or under the band's overall cap (R-LOBBY-15,
 *  `runUnderOverallCap`), its peak at or under the band's peak cap (R-LOBBY-21, `runUnderPeakCap`), AND its match score for the band's early weight (R-LOBBY-13, `matchScoreOf`) inside min..max,
 *  checked in exact integers (score x 100 against min x 100 .. max x 100, as the SQL's exact numeric does). An
 *  UNSCORED run (no weighted `strength`) is OUTSIDE every band since strength v2 (owner ruling 2026-11-16: "Unscored
 *  runs are kept out of Bronze, Silver and Gold lobbies"; it used to be inside, which let a top run from an old build
 *  into Bronze). A null band holds everything, unscored runs included. SQL twin: the `r.strength is not null` line of
 *  `pool_runs__pick` (supabase/migrations/2026-11-23-strength-v2.sql). */
export function runInStrengthBand(run: RunStrengths, band: StrengthBand | null): boolean {
  if (!band) return true;
  // R-LOBBY-23: a run with a Final Board Strength is judged by the band's two round score caps alone.
  if (runJudgedByRoundScores(run, band)) return runUnderRoundCaps(run, band);
  if (finiteOrNull(run.strength) === null) return false;
  if (!runUnderOverallCap(run, band) || !runUnderPeakCap(run, band)) return false;
  const s = matchScore100(run, band.earlyWeight);
  if (s === null) return false;
  return s >= band.min * 100 && s <= band.max * 100;
}

/**
 * How far OUTSIDE the band a run is, in strength points (R-LOBBY-FALLBACK-01, owner 2026-12-14: "use closest snapshot
 * if it cannot perfectly fit"). 0 = inside (`runInStrengthBand`), and for a null band. Otherwise the LARGEST amount by
 * which the run misses one of the limits that judge it: a run with a Final Board Strength by its Mid Game and Final
 * Board caps, any other scored run by its overall cap, its peak cap and the band's min..max. An UNSCORED run under a
 * band is infinitely far: it is seated after every scored one. Used only to ORDER a set's own runs when its band cannot
 * fill the table; it never lets a run into a band.
 */
export function bandDistanceOf(run: RunStrengths, band: StrengthBand | null): number {
  if (!band || runInStrengthBand(run, band)) return 0;
  const over = (v: number | null, cap: number | undefined): number => (v !== null && typeof cap === 'number' && Number.isFinite(cap) ? Math.max(0, v - cap) : 0);
  if (runJudgedByRoundScores(run, band)) return Math.max(over(finiteOrNull(run.final), band.finalCap), over(finiteOrNull(run.mid), band.midCap));
  const strength = finiteOrNull(run.strength);
  const s = matchScore100(run, band.earlyWeight);
  if (strength === null || s === null) return Number.POSITIVE_INFINITY;
  return Math.max(over(strength, band.overallCap), over(finiteOrNull(run.peak), band.peakCap), (band.min * 100 - s) / 100, (s - band.max * 100) / 100, 0);
}

/**
 * Is a RANKED DUOS recorded duo TEAM inside the band? Duo teams (`duo_runs`) are never scored and are out of scope of
 * strength v2 (design 2026-11-16, non-goals: "they keep today's rule, unscored and inside every band, and get no
 * peak"), so this is `runInStrengthBand` as it was before v2: an unscored team is INSIDE every band, and a team that
 * does carry a strength obeys the overall cap and min..max. Solo runs seated in a Duos table use `runInStrengthBand`.
 */
export function duoRunInStrengthBand(run: RunStrengths, band: StrengthBand | null): boolean {
  if (!band) return true;
  if (!runUnderOverallCap(run, band)) return false;
  const s = matchScore100(run, band.earlyWeight);
  if (s === null) return true;
  return s >= band.min * 100 && s <= band.max * 100;
}

/** Does the band carry a HARD cap (the overall cap, the peak cap or a round score cap)? Such a band never widens to
 *  "no band". */
const hasHardCap = (b: StrengthBand | null | undefined): boolean => typeof b?.overallCap === 'number' || typeof b?.peakCap === 'number' || hasRoundCaps(b);
const scoreBandOpen = (b: StrengthBand): boolean => b.min <= 0 && b.max >= 100;

/** One widening step: each capped side of min..max moves `BAND_WIDEN_STEP` outwards; the early weight, the overall
 *  cap and the peak cap are kept (R-LOBBY-15, R-LOBBY-21: a cap NEVER widens). Null once nothing is capped. A band
 *  with a hard cap whose min..max opens fully becomes its caps alone, `{ min: 0, max: 100, overallCap, peakCap }`, and
 *  only THAT widens to null (no further step: `bandSteps` never lists the null after it, so seat selection and the
 *  pool fetch never drop a cap). */
export function widenBand(band: StrengthBand | null): StrengthBand | null {
  if (!band) return null;
  if (scoreBandOpen(band)) return null;
  const next: StrengthBand = { min: Math.max(0, band.min - BAND_WIDEN_STEP), max: Math.min(100, band.max + BAND_WIDEN_STEP) };
  if (typeof band.earlyWeight === 'number') next.earlyWeight = band.earlyWeight;
  if (typeof band.overallCap === 'number') next.overallCap = band.overallCap;
  if (typeof band.peakCap === 'number') next.peakCap = band.peakCap;
  if (typeof band.midCap === 'number') next.midCap = band.midCap;
  if (typeof band.finalCap === 'number') next.finalCap = band.finalCap;
  return scoreBandOpen(next) && !hasHardCap(next) ? null : next;
}

/** The band and every widening of it. An uncapped band ends with null (anything goes); a band with a hard cap (the
 *  overall cap, R-LOBBY-15, or the peak cap, R-LOBBY-21) ends with its caps alone, never null. A null band is `[null]`. */
export function bandSteps(band: StrengthBand | null): (StrengthBand | null)[] {
  const out: (StrengthBand | null)[] = [band];
  let b = band;
  while (b) {
    const next = widenBand(b);
    if (!next && hasHardCap(b)) break; // the caps alone are the last step: never widened away
    out.push(next);
    b = next;
  }
  return out;
}

/** Seats a set of runs could fill under the per-player cap (a run with no known owner counts alone). The pool fetch
 *  widens its band until this reaches the table's seven opponent seats. The cap is the SHORT-table one (3): a table
 *  gives a player a third seat inside its band before the band widens (R-LOBBY-16), so the fetch must not widen
 *  sooner than seat selection would. */
export function seatableRuns(owners: readonly (string | null | undefined)[], cap = MAX_SEATS_PER_PLAYER_SHORT): number {
  const per = new Map<string, number>();
  let loose = 0;
  for (const o of owners) {
    if (!o) { loose++; continue; }
    per.set(o, (per.get(o) ?? 0) + 1);
  }
  let n = loose;
  for (const c of per.values()) n += Math.min(cap, c);
  return n;
}

/**
 * STRONG RUNS PER TABLE (owner 2026-11-16, R-LOBBY-17): "there should only be able to be 2 90+ strength boards and 2
 * 80+ strength boards in any given game in the plat/diamond/ascendant rank", read as two in the 80s PLUS two in the
 * 90s (owner, same day: "Two 80s plus two 90s"). A table seats at most `seats` recorded runs whose weighted strength
 * (`pool_runs.strength`, the "Game strength" number) is inside each tier; a run that would be the third is passed over
 * for the next one in the shuffle, and the limit is HARD (generated seats fill what is left, never a third run).
 * It holds on EVERY table: Bronze, Silver and Gold already keep these runs out with their overall caps (40 / 60 / 75,
 * R-LOBBY-15), so in practice it binds from Platinum up and in Practice on Platinum or All Ranks. Since the Platinum
 * and Diamond caps (R-LOBBY-22) a Platinum table can only hold runs at exactly 80 from these tiers, and a Diamond
 * table runs at 80 to 90, so the 90s limit there counts only runs at exactly 90. An unscored run is
 * in no tier. Below 80 nothing is limited, and no rank leans toward stronger runs (owner: "in ascendant there should
 * NOT be a skew to have more higher strength boards in the game. it should remain entirely unbiased").
 */
export interface StrengthTierLimit { min: number; max: number; seats: number }
export const STRENGTH_TIER_LIMITS: readonly StrengthTierLimit[] = Object.freeze([
  Object.freeze({ min: 90, max: 100, seats: 2 }),
  Object.freeze({ min: 80, max: 89, seats: 2 }),
]);

/** The index into `STRENGTH_TIER_LIMITS` of a run's weighted strength, or -1 (below 80, or unscored). */
export function strengthSeatTierOf(strength: number | null | undefined): number {
  if (typeof strength !== 'number' || !Number.isFinite(strength)) return -1;
  return STRENGTH_TIER_LIMITS.findIndex((t) => strength >= t.min && strength <= t.max);
}

/** Opponent seats at a table (8 seats, one is the player). */
export const OPPONENT_SEATS = 7;

export const sameBand = (a: StrengthBand | null | undefined, b: StrengthBand | null | undefined): boolean =>
  (a ?? null) === (b ?? null) || (!!a && !!b && a.min === b.min && a.max === b.max && a.earlyWeight === b.earlyWeight && a.overallCap === b.overallCap && a.peakCap === b.peakCap && a.midCap === b.midCap && a.finalCap === b.finalCap);
