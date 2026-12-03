/**
 * THE TRIAL POOL (owner 2026-12-02: "ranked should never seat unranked/trial boards ONLY ranked. yeah trials/unranked
 * should prob get their own pool"; R-UNRANKED-02, R-UNRANKED-05).
 *
 * On the server every Location Trial is its own pool lane (`trialPoolId`, supabase/migrations/2026-12-13-unranked-own-pool.sql)
 * with its own rolling window, and the Ranked sample the pool loader fetches never holds a trial run. So an Unranked
 * game fetches its trial's lane once, here: started when the trial's hero picker opens (`startUnranked`), awaited under
 * the launch curtain before the table is picked. The runs are checked whole (`isWholeRun`) and registered into the same
 * opponent pool as every other run; seat selection keeps them off every table but their own trial's (`seatQueuePriority`).
 *
 * One fetch per trial per session, refreshed when older than `TRIAL_POOL_STALE_MS` (new games of the trial arrive while
 * the session runs). One attempt with a short budget: a trial table that has nothing of its own falls back to the Ranked
 * pool on hand (R-UNRANKED-02), so a slow lane is given up on rather than waited out. Never rejects.
 *
 * Pure orchestration over injected deps, so the tests drive it without a network or real time.
 */
import type { BoardSnapshot, RunRegistration } from '@game/sim';
import type { SetId } from '@game/content';
import { isWholeRun, stampPoolRun, type PoolFetch } from './poolLoader';

/** One attempt's budget. A player is waiting under the launch curtain; the fetch usually began at the hero picker. */
export const TRIAL_POOL_TIMEOUT_MS = 8000;
/** A trial's lane is fetched again when the last answer is older than this. */
export const TRIAL_POOL_STALE_MS = 10 * 60 * 1000;

export interface TrialPoolDeps {
  /** A sample of whole runs of the lane `pool` in `setId` (`fetchPoolRuns` with `pool`). Rejects or honours `signal` on failure. */
  fetchRuns(pool: string, setId: SetId, signal: AbortSignal): Promise<PoolFetch>;
  /** All-or-nothing registration per run (`registerOpponentRuns`, idempotent). */
  registerRuns(runs: BoardSnapshot[][]): RunRegistration;
  now(): number;
  /** Timer seam (setTimeout in the app). Returns a cancel function. */
  schedule(fn: () => void, ms: number): () => void;
}

export interface TrialPoolState {
  status: 'idle' | 'ready' | 'failed';
  /** Whole runs registered by the last answer for this trial. */
  runs: number;
  /** Runs refused as incomplete. Should stay 0. */
  runsDropped: number;
}

export interface TrialPool {
  /** Fetch the lane `pool` of `setId` unless a fresh answer is on hand; joins a fetch in flight. Never rejects. */
  ensure(pool: string, setId: SetId): Promise<TrialPoolState>;
  state(pool: string): TrialPoolState;
}

export function createTrialPool(deps: TrialPoolDeps): TrialPool {
  const done = new Map<string, { at: number; state: TrialPoolState }>();
  const inFlight = new Map<string, Promise<TrialPoolState>>();

  const attempt = async (pool: string, setId: SetId): Promise<TrialPoolState> => {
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
      done.set(pool, { at: deps.now(), state });
      return state;
    } catch {
      // Keep what an earlier answer registered (registration only adds): the pool on hand still seats the table.
      return { ...(done.get(pool)?.state ?? { runs: 0, runsDropped: 0 }), status: 'failed' };
    } finally {
      (cancel as (() => void) | null)?.();
    }
  };

  return {
    ensure(pool, setId) {
      const prior = done.get(pool);
      if (prior && deps.now() - prior.at < TRIAL_POOL_STALE_MS) return Promise.resolve(prior.state);
      const running = inFlight.get(pool);
      if (running) return running;
      const p = attempt(pool, setId).finally(() => { inFlight.delete(pool); });
      inFlight.set(pool, p);
      return p;
    },
    state: (pool) => done.get(pool)?.state ?? { status: 'idle', runs: 0, runsDropped: 0 },
  };
}
