/**
 * FETCHING THE SHARED POOL AS WHOLE RUNS (R-LOBBY-08, 2026-09-29).
 *
 * Primary path: the `pool_runs_sample` RPC (supabase/migrations/2026-09-29-pool-whole-runs.sql). The server draws
 * `POOL_SAMPLE_RUNS` runs uniformly at random from every eligible run of this set and build version (owner: "i want
 * opponent snapshots to be completely random but i want them to be accurate"), and returns ONE ROW PER RUN with all
 * of its boards, so a run is present whole or absent. One request, bounded payload, constant server cost.
 *
 * Fallback path, until the owner has run that SQL (feature-detected: the RPC answers "function not found"): list
 * the pool's board identities (no snapshots), group them into runs client-side, keep the eligible ones, draw the
 * same uniform sample, then download those runs' boards BY RUN (`seed in (...)`, no row limit per run). Still whole
 * runs by construction: a run's boards are never cut by a per-wave or per-page limit, and the loader re-checks
 * every run against the wave count the listing saw (`isWholeRun`).
 *
 * The api is injected so the tests drive both paths without a network.
 *
 * SPLIT EARLY / LATE BANDS (R-LOBBY-13, 2026-10-06): a band with an early weight is sent as (`p_early_weight`,
 * `p_strength_min`, `p_strength_max`) and the server filters each run's blended score
 * (supabase/migrations/2026-10-06-early-late-strength.sql). Before the owner runs that SQL the RPC has no
 * `p_early_weight`, PostgREST answers "function not found", and the session drops ONLY the weight
 * (`PoolFetchSession.splitBandsMissing`): the same min/max is sent the 2026-09-30 way and filters the weighted
 * `strength`, and seat selection agrees (those rows carry no early/late, so `matchScoreOf` reads `strength`).
 *
 * OVERALL STRENGTH CAPS (R-LOBBY-15, 2026-10-09): a band with an `overallCap` (Bronze 40, Silver 60, Gold 75) also sends
 * `p_strength_cap`, and the server drops every run whose weighted `strength` is above it
 * (supabase/migrations/2026-10-09-strength-overall-caps.sql). Before the owner runs that SQL the RPC has no
 * `p_strength_cap`, PostgREST answers "function not found", and the session drops ONLY the cap
 * (`PoolFetchSession.capsMissing`): the same band (min/max, early weight) is asked for as before. The cap still holds:
 * every delivered row carries its `strength`, the loader stamps it on each board (`runStrength`), and seat selection
 * (`runInStrengthBand`, runLobby.ts) refuses a run over the cap at every widening step. The widening here also counts
 * only the delivered runs under the cap (`runUnderOverallCap`), so a sample padded with over-cap runs still widens.
 *
 * THE PEAK CAP (R-LOBBY-21, 2026-11-17): a band with a `peakCap` (Bronze, Silver, Gold: 90) also sends `p_peak_cap`,
 * and the server drops every run whose best real board from round 4 on ranks above it
 * (supabase/migrations/2026-11-24-strength-peak-cap.sql). Before the owner runs that SQL the RPC has no `p_peak_cap`,
 * PostgREST answers "function not found", and the session drops ONLY the peak cap
 * (`PoolFetchSession.peakCapsMissing`), tried before the older fallbacks. Each delivered row carries its peak
 * (`strength_peak`), the loader stamps it on each board (`runStrengthPeak`), and seat selection refuses a run over
 * the cap at every widening step; a server from before that SQL delivers no peak, and the cap then cannot be checked
 * (`runUnderPeakCap`).
 *
 * THE ROUND SCORE CAPS (R-LOBBY-23, 2026-12-01): a band with a `midCap` / `finalCap` (every medal below Ascendant)
 * also sends `p_mid_cap` / `p_final_cap`, and the server judges every run that has a Final Board Strength by those
 * two alone (supabase/migrations/2026-12-11-round-score-bands.sql); a run without one is still judged by the older
 * arguments, which are sent as before. Before the owner runs that SQL the RPC has neither argument, PostgREST answers
 * "function not found", and the session drops ONLY the two round caps (`PoolFetchSession.roundCapsMissing`), tried
 * before every older fallback: the draw is then exactly the one of before. Each delivered row carries the two scores
 * (`strength_mid`, `strength_final`), the loader stamps them on each board (`runStrengthMid`, `runStrengthFinal`),
 * and seat selection applies the same rule (`runInStrengthBand`).
 */
import { MIN_RUN_WAVES, OPPONENT_SEATS, runLongEnough, bandSteps, hasRoundCaps, runUnderHardCaps, runWavesCover, seatableRuns, type BoardSnapshot, type StrengthBand } from '@game/sim';
import type { SetId } from '@game/content';
import type { PoolFetch, PoolRun } from './poolLoader';
import { poolPatchArg } from './poolPatch';

/** Runs per sample: about the size of the whole live pool today (150 runs, ~1,760 boards, ~2 MB of JSON before
 *  compression, the same as the old 17 x 120 per-wave pull), and far more than the 7 seats a lobby needs. */
export const POOL_SAMPLE_RUNS = 150;
/** Fallback listing: rows per page (PostgREST's max-rows), read until a short page (R-NET-01: never a silent cut).
 *  `FALLBACK_MAX_PAGES` is only a runaway guard: reaching it FAILS the fetch rather than serve a partial listing. */
export const FALLBACK_PAGE = 1000;
export const FALLBACK_MAX_PAGES = 1000;
/** Fallback download: runs per `seed in (...)` request; each request is paged to the end (`boardsForSeeds`). */
export const FALLBACK_RUNS_PER_REQUEST = 40;

export interface SampleRow { run_key: string; author: string; user_id: string | null; wave_count: number; boards: BoardSnapshot[] | null;
  /** The run's strength percentile (R-LOBBY-09); absent before the 2026-09-30 SQL, null = unscored. */
  strength?: number | string | null;
  /** The run's EARLY / LATE ratings (R-LOBBY-13); absent before the 2026-10-06 early/late SQL, null = unscored. */
  strength_early?: number | string | null;
  strength_late?: number | string | null;
  /** The run's PEAK (R-LOBBY-21); absent before the 2026-11-24 peak SQL, null = unscored. */
  strength_peak?: number | string | null;
  /** The run's Mid Game and Final Board Strength (R-LOBBY-23); absent before the 2026-12-11 round score SQL, null =
   *  no round scores (and `strength_mid` alone null on a run that ended before round 9). */
  strength_mid?: number | string | null;
  strength_final?: number | string | null }
export interface SampleArgs {
  p_limit: number; p_set: string; p_patch_prefix: string | null; p_exclude_user: string | null;
  /** The matchmaking band (R-LOBBY-09). Only sent once the server has it (`PoolFetchSession.bandsMissing`). */
  p_strength_min?: number; p_strength_max?: number;
  /** The band's early weight (R-LOBBY-13): min/max then filter the blended score. Only sent once the server has it
   *  (`PoolFetchSession.splitBandsMissing`). */
  p_early_weight?: number;
  /** The band's overall cap (R-LOBBY-15): runs whose weighted `strength` is above it are not drawn. Only sent once the
   *  server has it (`PoolFetchSession.capsMissing`). */
  p_strength_cap?: number;
  /** The band's peak cap (R-LOBBY-21): runs whose peak is above it are not drawn. Only sent once the server has it
   *  (`PoolFetchSession.peakCapsMissing`). */
  p_peak_cap?: number;
  /** The band's Mid Game and Final Board caps (R-LOBBY-23): a run with a Final Board Strength is drawn by these two
   *  alone. Only sent once the server has them (`PoolFetchSession.roundCapsMissing`). */
  p_mid_cap?: number;
  p_final_cap?: number;
  /** The pool LANE (R-UNRANKED-05, 2026-12-13-unranked-own-pool.sql): one lane (a trial's, `trialPoolId`), or `'*'` for
   *  EVERY lane (`ALL_POOLS`, what an Unranked game asks for, R-UNRANKED-06, 2026-12-16-unranked-free-for-all.sql).
   *  Absent = the Ranked lane, which is what every Ranked and Practice fetch asks for (it is never sent for them, so
   *  their draw is unchanged). */
  p_pool?: string;
}
export interface LightRow { author: string | null; hero_id: string; seed: number | null; wave: number; user_id: string | null; set_id: string | null }
export interface ApiError { code?: string; message: string }
type Res<T> = Promise<{ data: T | null; error: ApiError | null }>;

export interface PoolApi {
  sample(args: SampleArgs, signal: AbortSignal): Res<SampleRow[]>;
  /** One page of board identities for this build version, stable order (by id). */
  lightPage(patchPrefix: string, from: number, to: number, signal: AbortSignal): Res<LightRow[]>;
  /** EVERY board of these seeds for this build version (paged to the end by the implementation, R-NET-01). */
  boardsForSeeds(patchPrefix: string, seeds: number[], signal: AbortSignal): Res<Array<{ snapshot: BoardSnapshot; user_id: string | null }>>;
}

export interface PoolFetchOptions {
  setId: SetId;
  patchPrefix: string;
  /** Runs asked for; absent = `POOL_SAMPLE_RUNS`. */
  limit?: number;
  /** Uniform [0, 1). `Math.random` in the app; seeded in tests. */
  random(): number;
  /** The player's matchmaking band (R-LOBBY-09); null = uncapped (no rank yet). */
  band?: StrengthBand | null;
  /** UNRANKED (R-UNRANKED-06): fetch this pool lane instead of the Ranked one: `ALL_POOLS` (every lane, an Unranked
   *  game) or one lane (`trialPoolId`). Absent = Ranked. */
  pool?: string;
}

/** Session memory: once the RPC answered "not found", go straight to the fallback. `bandsMissing`: the RPC exists
 *  but does not take a band yet (the 2026-09-30 SQL has not been run), so the band is not sent this session.
 *  `splitBandsMissing`: the RPC takes a band but no early weight yet (the 2026-10-06 early/late SQL has not been run),
 *  so the band's min/max is sent without the weight (it then filters the weighted strength) this session.
 *  `capsMissing`: the RPC takes no overall cap yet (the 2026-10-09 caps SQL has not been run), so the cap is not sent
 *  this session and holds client-side only (seat selection, R-LOBBY-15).
 *  `peakCapsMissing`: the RPC takes no peak cap yet (the 2026-11-24 peak SQL has not been run), so it is not sent this
 *  session (R-LOBBY-21).
 *  `roundCapsMissing`: the RPC takes no Mid Game / Final Board cap yet (the 2026-12-11 round score SQL has not been
 *  run), so they are not sent this session and every run is drawn by the older arguments (R-LOBBY-23). */
export interface PoolFetchSession { rpcMissing: boolean; bandsMissing?: boolean; splitBandsMissing?: boolean; capsMissing?: boolean; peakCapsMissing?: boolean; roundCapsMissing?: boolean }

/** PostgREST's "no such function" (schema cache miss), Postgres' undefined_function, or a bare 404. */
export function isMissingFunction(error: ApiError | null | undefined): boolean {
  if (!error) return false;
  return error.code === 'PGRST202' || error.code === '42883' || error.code === '404' || /could not find the function/i.test(error.message);
}

const keyOf = (author: string | null | undefined, heroId: string, seed: number | null | undefined): string => `${author ?? 'anon'}|${heroId}|${seed}`;

/** Uniform sample of `n` from `items` (partial Fisher-Yates on a copy). */
export function sampleUniform<T>(items: readonly T[], n: number, random: () => number): T[] {
  const a = [...items];
  const k = Math.min(n, a.length);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(random() * (a.length - i));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.slice(0, k);
}

const strengthOfRow = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** One delivered row as the loader's run. */
export function poolRunOfRow(r: SampleRow): PoolRun {
  const strength = strengthOfRow(r.strength);
  const early = strengthOfRow(r.strength_early);
  const late = strengthOfRow(r.strength_late);
  const peak = strengthOfRow(r.strength_peak);
  const mid = strengthOfRow(r.strength_mid);
  const final = strengthOfRow(r.strength_final);
  return {
    key: r.run_key, ownerId: r.user_id, waves: r.wave_count, snaps: Array.isArray(r.boards) ? r.boards : [],
    ...(strength !== undefined ? { strength } : {}),
    ...(early !== undefined ? { early } : {}), ...(late !== undefined ? { late } : {}),
    ...(peak !== undefined ? { peak } : {}),
    ...(mid !== undefined ? { mid } : {}), ...(final !== undefined ? { final } : {}),
  };
}

/** Who a delivered run belongs to, for the seat estimate (the account, else the author in the run key). */
function ownerOfRun(r: PoolRun): string | null {
  if (r.ownerId) return `id:${r.ownerId}`;
  const author = r.key.split('|')[0];
  return author && author !== 'anon' ? `name:${author.toLowerCase()}` : null;
}

/**
 * One sample of whole runs. With a band (R-LOBBY-09) the server draws only runs inside it (unscored runs count as
 * inside); when those cannot fill a table under the per-player cap, the band widens step by step (+10 on each
 * capped side, `bandSteps`) and the wider sample is merged in, until it can or the band is uncapped. The number of
 * widening steps is reported (`widenings`) for pool telemetry. Before the server takes a band, the band is dropped
 * for the session (feature-detected) and the sample is exactly the uncapped one of before.
 */
export async function fetchPoolRuns(api: PoolApi, opts: PoolFetchOptions, signal: AbortSignal, session: PoolFetchSession): Promise<PoolFetch> {
  if (!session.rpcMissing) {
    // `p_exclude_user` stays null (owner 2026-09-30: your own runs are opponents too). The SQL keeps the parameter,
    // defaulting to null.
    const base: SampleArgs = { p_limit: opts.limit ?? POOL_SAMPLE_RUNS, p_set: opts.setId, p_patch_prefix: poolPatchArg(opts.patchPrefix), p_exclude_user: null, ...(opts.pool ? { p_pool: opts.pool } : {}) };
    const steps = bandSteps(opts.band ?? null);
    const byKey = new Map<string, PoolRun>();
    let widenings = 0;
    for (let i = 0; i < steps.length; i++) {
      const band = session.bandsMissing ? null : steps[i]!;
      const plainBand: SampleArgs | null = band ? { ...base, p_strength_min: band.min, p_strength_max: band.max } : null;
      const split = !!band && typeof band.earlyWeight === 'number' && !session.splitBandsMissing;
      const splitArgs: SampleArgs | null = plainBand ? (split ? { ...plainBand, p_early_weight: band!.earlyWeight } : plainBand) : null;
      const capped = !!splitArgs && typeof band?.overallCap === 'number' && !session.capsMissing && !session.splitBandsMissing;
      const cappedArgs: SampleArgs = splitArgs ? (capped ? { ...splitArgs, p_strength_cap: band!.overallCap } : splitArgs) : base;
      const peaked = !!splitArgs && typeof band?.peakCap === 'number' && !session.peakCapsMissing && !session.capsMissing && !session.splitBandsMissing;
      const peakArgs: SampleArgs = peaked ? { ...cappedArgs, p_peak_cap: band!.peakCap } : cappedArgs;
      const rounded = !!splitArgs && hasRoundCaps(band) && !session.roundCapsMissing && !session.peakCapsMissing && !session.capsMissing && !session.splitBandsMissing;
      const args: SampleArgs = rounded
        ? { ...peakArgs, ...(typeof band!.midCap === 'number' ? { p_mid_cap: band!.midCap } : {}), ...(typeof band!.finalCap === 'number' ? { p_final_cap: band!.finalCap } : {}) }
        : peakArgs;
      let res = await api.sample(args, signal);
      if (res.error && rounded && isMissingFunction(res.error)) {
        // The RPC takes no round score caps yet (R-LOBBY-23 SQL not run): drop them for the session and ask for the
        // same band the earlier way. That server delivers no round scores, so seat selection judges the same way.
        session.roundCapsMissing = true;
        res = await api.sample(peakArgs, signal);
      }
      if (res.error && peaked && isMissingFunction(res.error)) {
        // The RPC takes no peak cap yet (R-LOBBY-21 SQL not run): drop it for the session and ask for the same band and
        // overall cap without it.
        session.peakCapsMissing = true;
        res = await api.sample(cappedArgs, signal);
      }
      if (res.error && capped && isMissingFunction(res.error)) {
        // The RPC takes no overall cap yet (R-LOBBY-15 SQL not run): drop the cap for the session and ask for the same
        // band without it. Seat selection still refuses every run over the cap (the rows carry `strength`).
        session.capsMissing = true;
        res = await api.sample(splitArgs!, signal);
      }
      if (res.error && split && isMissingFunction(res.error)) {
        // The RPC takes a band but not an early weight yet (R-LOBBY-13 SQL not run): drop the weight for the session
        // and send the same min/max the 2026-09-30 way (it filters the weighted strength).
        session.splitBandsMissing = true;
        res = await api.sample(plainBand!, signal);
      }
      if (res.error && band && isMissingFunction(res.error)) {
        // The RPC exists but not with a band yet: drop the band for the session and ask the plain way.
        session.bandsMissing = true;
        res = await api.sample(base, signal);
      }
      if (res.error) {
        if (!isMissingFunction(res.error)) throw new Error(res.error.message);
        session.rpcMissing = true;
        break;
      }
      widenings = i;
      for (const r of res.data ?? []) {
        if (byKey.has(r.run_key)) continue;
        byKey.set(r.run_key, poolRunOfRow(r));
      }
      // Enough runs to seat a table (or nothing narrower to ask for): stop widening. Only runs under the overall cap
      // count (R-LOBBY-15, and under the peak cap, R-LOBBY-21; the round score caps for a run they judge, R-LOBBY-23):
      // before the caps SQL the server delivers over-cap runs that seat selection will refuse.
      const seatable = [...byKey.values()].filter((r) => runUnderHardCaps(r, opts.band));
      if (session.bandsMissing || !steps[i] || seatableRuns(seatable.map(ownerOfRun)) >= OPPONENT_SEATS) break;
    }
    if (!session.rpcMissing) return { runs: [...byKey.values()], path: 'rpc', ...(opts.band && !session.bandsMissing ? { widenings } : {}) };
  }
  // A named pool (every lane, or one trial's) has no fallback: the listing below cannot tell lanes apart, and an
  // Unranked table seats the Ranked pool on hand anyway (R-UNRANKED-02).
  if (opts.pool) return { runs: [], path: 'fallback' };
  return { runs: await fallbackRuns(api, opts, signal), path: 'fallback' };
}

async function fallbackRuns(api: PoolApi, opts: PoolFetchOptions, signal: AbortSignal): Promise<PoolRun[]> {
  // 1. Every board identity of this build version, grouped by run.
  const byRun = new Map<string, { waves: Set<number>; ownerId: string | null; setId: string; seed: number }>();
  let complete = false;
  for (let page = 0; page < FALLBACK_MAX_PAGES; page++) {
    const from = page * FALLBACK_PAGE;
    const res = await api.lightPage(opts.patchPrefix, from, from + FALLBACK_PAGE - 1, signal);
    if (res.error) throw new Error(res.error.message);
    const rows = res.data ?? [];
    for (const r of rows) {
      if (r.seed === null || r.seed === undefined) continue; // no run identity
      const k = keyOf(r.author, r.hero_id, r.seed);
      let e = byRun.get(k);
      if (!e) byRun.set(k, e = { waves: new Set(), ownerId: r.user_id, setId: r.set_id ?? 'set1', seed: r.seed });
      e.waves.add(r.wave);
    }
    if (rows.length < FALLBACK_PAGE) { complete = true; break; }
  }
  if (!complete) throw new Error(`pool listing passed ${FALLBACK_MAX_PAGES} pages`);
  // 2. The eligible runs of this set (the same rule as seat selection), yours included, sampled uniformly.
  const eligible = [...byRun.entries()].filter(([, e]) =>
    e.setId === opts.setId
    && e.waves.size >= MIN_RUN_WAVES && runLongEnough(Math.max(...e.waves)) && runWavesCover([...e.waves]));
  const picked = sampleUniform(eligible, POOL_SAMPLE_RUNS, opts.random);
  // 3. Download the picked runs WHOLE: by seed, with no per-wave or per-run limit.
  const want = new Map(picked);
  const snapsByRun = new Map<string, BoardSnapshot[]>();
  const seeds = [...new Set(picked.map(([, e]) => e.seed))];
  const chunks: number[][] = [];
  for (let i = 0; i < seeds.length; i += FALLBACK_RUNS_PER_REQUEST) chunks.push(seeds.slice(i, i + FALLBACK_RUNS_PER_REQUEST));
  const results = await Promise.all(chunks.map((c) => api.boardsForSeeds(opts.patchPrefix, c, signal)));
  for (const res of results) {
    if (res.error) throw new Error(res.error.message);
    for (const row of res.data ?? []) {
      const s = row.snapshot;
      if (!s) continue;
      const k = keyOf(s.author, s.heroId, s.seed);
      if (!want.has(k)) continue; // another run that shares a seed
      const list = snapsByRun.get(k);
      if (list) list.push(s); else snapsByRun.set(k, [s]);
    }
  }
  return [...want.entries()].map(([key, e]) => ({
    key, ownerId: e.ownerId, waves: e.waves.size,
    snaps: (snapsByRun.get(key) ?? []).sort((a, b) => a.wave - b.wave),
  }));
}
