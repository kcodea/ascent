/**
 * THE POOL WITH SEVERAL PLACES LIVE (owner 2026-12-22, R-SEASON-04). A season has three places and a game rolls one of
 * them, so the pool holds a sample of EACH live place's own games, plus the newest games of the season's other places that
 * fit a place with few of its own (never an older set's: owner 2026-12-22). With one live set this is exactly the one 150-run sample of before.
 *
 * Pure: it builds its reads from the loader's own fetch (`fetchPoolRuns`) and the device's run cache (`cachedSample`).
 */
import { SETS, borrowSourcesOf, liveSets, snapshotFallbackOf, type SetId } from '@game/content';
import { cardsAbsentAt, runFitsPlace, type StrengthBand } from '@game/sim';
import { POOL_SAMPLE_RUNS, fetchPoolRuns, isMissingFunction, poolRunOfRow, type PoolApi, type PoolFetchSession } from './poolFetch';
import { poolPatchArg } from './poolPatch';
import type { PoolFetch, PoolRun } from './poolLoader';
import { cachedSample, type DeltaRpc, type DeltaStats, type RunCacheStore } from './poolRunCache';

/** Borrowed runs per place: far more than seven seats, so two games in a row do not meet the same table. */
export const BORROW_RUNS = 40;
/** A place whose own sample holds this many games borrows none (`seatRunLobby` seats its own first either way). */
export const OWN_ENOUGH = 75;

/** Does a draw of `setId`'s games ask for the player's medal band? Not where the games are few: a set that fills from another
 *  (`snapshotFallback`), or a Season 1 place. A place is scored from 20 games (R-SEASON-05), and a band would draw only some of
 *  those: all of them come down, and the table seats the ones in the player's medal first, then its nearest others. */
export const setTakesBand = (setId: SetId): boolean => !snapshotFallbackOf(setId) && !SETS[setId].borrowsNewest;

/** The live sets the pool samples, and how many runs of each. One live set: the whole sample, as before. */
export function livePoolPlan(): { setId: SetId; limit: number; band: boolean }[] {
  const live = liveSets();
  const limit = live.length > 1 ? Math.min(POOL_SAMPLE_RUNS, OWN_ENOUGH) : POOL_SAMPLE_RUNS;
  return live.map((s) => ({ setId: s.id, limit, band: setTakesBand(s.id) }));
}

export interface LivePoolOptions { patchPrefix: string; random(): number; band: StrengthBand | null }

/** One sample per live set, side by side. `own` = how many games of its own each place got. */
export async function fetchLivePool(api: PoolApi, opts: LivePoolOptions, signal: AbortSignal, session: PoolFetchSession): Promise<PoolFetch & { own: Map<SetId, number> }> {
  const plan = livePoolPlan();
  const got = await Promise.all(plan.map((p) => fetchPoolRuns(api, { setId: p.setId, limit: p.limit, patchPrefix: opts.patchPrefix, random: opts.random, band: p.band ? opts.band : null }, signal, session)));
  const widened = got.map((g) => g.widenings).filter((n): n is number => typeof n === 'number');
  return {
    runs: got.flatMap((g) => g.runs), path: got.some((g) => g.path === 'fallback') ? 'fallback' : 'rpc',
    ...(widened.length ? { widenings: Math.max(...widened) } : {}),
    own: new Map(plan.map((p, i) => [p.setId, got[i]!.runs.length])),
  };
}

/** What `pool_runs_newest_keys` is asked (2027-01-10-borrow-newest.sql). */
export interface NewestArgs { p_set: string; p_from: string[]; p_absent: string[]; p_limit: number; p_patch_prefix: string | null }
export const newestArgs = (setId: SetId, patchPrefix: string): NewestArgs =>
  ({ p_set: setId, p_from: borrowSourcesOf(setId), p_absent: [...cardsAbsentAt(setId)], p_limit: BORROW_RUNS, p_patch_prefix: poolPatchArg(patchPrefix) });

export interface BorrowDeps {
  api: PoolApi;
  newestKeys(args: NewestArgs, signal: AbortSignal): ReturnType<DeltaRpc['keys']>;
  boards: DeltaRpc['boards'];
  store: RunCacheStore;
  now(): number;
  stats?: DeltaStats;
}

/**
 * The games a place borrows: the server's newest that fit it, boards from the device's cache where it has them. A server
 * without the function: an ordinary sample of the season's other places, cut to the games that fit here.
 */
export async function fetchBorrowed(deps: BorrowDeps, setId: SetId, opts: Omit<LivePoolOptions, 'band'>, signal: AbortSignal, session: PoolFetchSession): Promise<PoolFetch> {
  const missing = { data: null, error: { code: 'PGRST202', message: 'pool_runs_newest_keys is not on this server' } };
  const read = cachedSample({
    keys: (_a, sig) => deps.newestKeys(newestArgs(setId, opts.patchPrefix), sig),
    boards: deps.boards,
    sample: () => Promise.resolve(missing),
  }, deps.store, {}, deps.now, deps.stats);
  const res = await read({ p_limit: BORROW_RUNS, p_set: setId, p_patch_prefix: poolPatchArg(opts.patchPrefix), p_exclude_user: null }, signal);
  if (!res.error) return { runs: (res.data ?? []).map(poolRunOfRow), path: 'rpc' };
  if (!isMissingFunction(res.error)) throw new Error(res.error.message);
  const got = await Promise.all(borrowSourcesOf(setId).map((from) => fetchPoolRuns(deps.api, { setId: from, patchPrefix: opts.patchPrefix, random: opts.random, band: null }, signal, session)));
  const fits = (r: PoolRun): boolean => r.snaps.length > 0 && runFitsPlace({ snaps: r.snaps, heroId: r.snaps[0]!.heroId }, setId);
  return { runs: got.flatMap((g) => g.runs).filter(fits), path: 'fallback' };
}
