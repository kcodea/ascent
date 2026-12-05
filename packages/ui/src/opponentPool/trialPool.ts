/**
 * THE UNRANKED POOL FETCH (R-UNRANKED-02, R-UNRANKED-05, R-UNRANKED-06).
 *
 * Owner 2026-12-03: "for unranked, i think we want it to basically be a free for all. no matter what the game
 * mode/rules/rifts/location of unranked is, it'll just pull snapshots from both unranked and ranked snapshots."
 *
 * On the server every Location Trial RECORDS into its own pool lane (`trialPoolId`, 2026-12-13-unranked-own-pool.sql), and
 * the Ranked sample the pool loader fetches never holds an Unranked run. So an Unranked game fetches EVERY lane once,
 * here (`ALL_POOLS`, `p_pool = '*'`, 2026-12-16-unranked-free-for-all.sql): Ranked runs and every trial's runs, for the
 * trial's set. Started when the trial's hero picker opens (`startUnranked`), awaited under the launch curtain before the
 * table is picked. The runs are checked whole (`isWholeRun`) and registered into the same opponent pool as every other
 * run; seat selection seats them all at an Unranked table and none of the Unranked ones at a Ranked table
 * (`seatQueuePriority`).
 *
 * One fetch per (pool, set) per session, refreshed when older than `TRIAL_POOL_STALE_MS` (new games arrive while the
 * session runs). One attempt with a short budget: an Unranked table that gets nothing seats the Ranked pool on hand
 * (R-UNRANKED-02), so a slow fetch is given up on rather than waited out. Never rejects.
 *
 * Pure orchestration over injected deps, so the tests drive it without a network or real time.
 */
import { ALL_POOLS, type BoardSnapshot, type RunRegistration, type UnrankedTrial } from '@game/sim';
import type { SetId } from '@game/content';
import { isWholeRun, stampPoolRun, type PoolFetch } from './poolLoader';

/** One attempt's budget. A player is waiting under the launch curtain; the fetch usually began at the hero picker. */
export const TRIAL_POOL_TIMEOUT_MS = 8000;
/** A trial's lane is fetched again when the last answer is older than this. */
export const TRIAL_POOL_STALE_MS = 10 * 60 * 1000;

/** What an Unranked game of `trial` asks the server for (R-UNRANKED-06): EVERY lane (`ALL_POOLS`), in the trial's set.
 *  Never the trial's own lane alone, whatever the trial's rules, rift or Location. */
export function unrankedPoolRequest(trial: Pick<UnrankedTrial, 'setId'>): { pool: string; setId: SetId } {
  return { pool: ALL_POOLS, setId: trial.setId };
}

export interface TrialPoolDeps {
  /** A sample of whole runs of the lane `pool` (`ALL_POOLS` for Unranked) in `setId` (`fetchPoolRuns` with `pool`).
   *  Rejects or honours `signal` on failure. */
  fetchRuns(pool: string, setId: SetId, signal: AbortSignal): Promise<PoolFetch>;
  /** All-or-nothing registration per run (`registerOpponentRuns`, idempotent). */
  registerRuns(runs: BoardSnapshot[][]): RunRegistration;
  now(): number;
  /** Timer seam (setTimeout in the app). Returns a cancel function. */
  schedule(fn: () => void, ms: number): () => void;
}

export interface TrialPoolState {
  status: 'idle' | 'ready' | 'failed';
  /** Whole runs registered by the last answer for this pool and set. */
  runs: number;
  /** Runs refused as incomplete. Should stay 0. */
  runsDropped: number;
}

export interface TrialPool {
  /** Fetch the lane `pool` of `setId` unless a fresh answer is on hand; joins a fetch in flight. Never rejects. */
  ensure(pool: string, setId: SetId): Promise<TrialPoolState>;
  state(pool: string, setId: SetId): TrialPoolState;
}

export function createTrialPool(deps: TrialPoolDeps): TrialPool {
  const done = new Map<string, { at: number; state: TrialPoolState }>();
  const inFlight = new Map<string, Promise<TrialPoolState>>();

  // One answer per (pool, set): every Unranked game asks for the same `ALL_POOLS`, so the set tells two trials apart.
  const keyOf = (pool: string, setId: SetId): string => `${pool}|${setId}`;

  const attempt = async (pool: string, setId: SetId, key: string): Promise<TrialPoolState> => {
    const ctl = new AbortController();
    let cancel: (() => void) | null = null;
    try {
      const got = await new Promise<PoolFetch>((resolve, reject) => {
        cancel = deps.schedule(() => { ctl.abort(); reject(new Error('timeout')); }, TRIAL_POOL_TIMEOUT_MS);
        deps.fetchRuns(pool, setId, ctl.signal).then(resolve, reject);
      });
      let dropped = 0;
      const whole = got.runs.filter((r) => (isWholeRun(r) ? true : (dropped++, false)));
      const res = whole.length ? deps.registerRuns(whole.map(stampPoolRun)) : { runs: 0, boards: 0, dropped: 0 };
      const state: TrialPoolState = { status: 'ready', runs: res.runs, runsDropped: dropped + res.dropped };
      done.set(key, { at: deps.now(), state });
      return state;
    } catch {
      // Keep what an earlier answer registered (registration only adds): the pool on hand still seats the table.
      return { ...(done.get(key)?.state ?? { runs: 0, runsDropped: 0 }), status: 'failed' };
    } finally {
      (cancel as (() => void) | null)?.();
    }
  };

  return {
    ensure(pool, setId) {
      const key = keyOf(pool, setId);
      const prior = done.get(key);
      if (prior && deps.now() - prior.at < TRIAL_POOL_STALE_MS) return Promise.resolve(prior.state);
      const running = inFlight.get(key);
      if (running) return running;
      const p = attempt(pool, setId, key).finally(() => { inFlight.delete(key); });
      inFlight.set(key, p);
      return p;
    },
    state: (pool, setId) => done.get(keyOf(pool, setId))?.state ?? { status: 'idle', runs: 0, runsDropped: 0 },
  };
}
