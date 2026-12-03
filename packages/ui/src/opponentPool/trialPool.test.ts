import { afterEach, describe, expect, it } from 'vitest';
import { OPPONENT_POOL, createRunLobby, playableHeroes, registerOpponentRuns, resetLobbyDrivers, trialPoolId, type BoardSnapshot } from '@game/sim';
import { fetchPoolRuns, type PoolApi, type SampleArgs, type SampleRow } from './poolFetch';
import { createTrialPool, TRIAL_POOL_STALE_MS, TRIAL_POOL_TIMEOUT_MS, type TrialPoolDeps } from './trialPool';
import type { PoolFetch, PoolRun } from './poolLoader';

/**
 * THE TRIAL POOL (R-UNRANKED-05; owner 2026-12-02: "trials/unranked should prob get their own pool"). An Unranked game
 * fetches its trial's lane (`p_pool`), registers it whole, and seat selection seats it only at that trial's tables.
 */
const HEROES = playableHeroes().map((h) => h.id);
const TRIAL = 'outskirts-summit';
const snaps = (author: string, heroId: string, seed: number, trialId?: string): BoardSnapshot[] =>
  Array.from({ length: 8 }, (_, i) => ({
    v: 1, wave: i + 1, heroId, resolve: 30, tier: Math.min(6, 1 + Math.floor((i + 1) / 3)), triples: 0, tribes: [], threat: 'glass',
    power: (i + 1) * 10, seed, origin: 'self', author, setId: 'set2',
    ...(trialId ? { queue: 'unranked', trialId } : {}),
    minions: [{ cardId: 'pack', attack: i + 1, health: i + 1, keywords: [], golden: false }],
  } as unknown as BoardSnapshot));
const run = (author: string, heroId: string, seed: number, trialId?: string): PoolRun => ({ key: `${author}|${heroId}|${seed}`, ownerId: `u-${author}`, waves: 8, snaps: snaps(author, heroId, seed, trialId) });

afterEach(() => { OPPONENT_POOL.length = 0; });

function harness(answer: (pool: string) => Promise<PoolFetch>) {
  let now = 0;
  const timers: Array<{ at: number; fn: () => void; live: boolean }> = [];
  const asked: string[] = [];
  const deps: TrialPoolDeps = {
    fetchRuns: (pool, _set, _signal) => { asked.push(pool); return answer(pool); },
    registerRuns: registerOpponentRuns,
    now: () => now,
    schedule: (fn, ms) => { const t = { at: now + ms, fn, live: true }; timers.push(t); return () => { t.live = false; }; },
  };
  const advance = (ms: number): void => { now += ms; for (const t of timers) if (t.live && t.at <= now) { t.live = false; t.fn(); } };
  return { pool: createTrialPool(deps), asked, advance };
}

describe('the trial pool', () => {
  it('asks the server for the trial lane, never the Ranked one (poolFetch sends p_pool; no fallback listing)', async () => {
    const seen: SampleArgs[] = [];
    const api: PoolApi = {
      async sample(args) { seen.push(args); return { data: [] as SampleRow[], error: null }; },
      async lightPage() { throw new Error('a trial lane never lists the boards table'); },
      async boardsForSeeds() { throw new Error('a trial lane never lists the boards table'); },
    };
    await fetchPoolRuns(api, { setId: 'set2', patchPrefix: '0.1.0+', random: () => 0.5, band: null, pool: trialPoolId(TRIAL) }, new AbortController().signal, { rpcMissing: false });
    expect(seen.map((a) => a.p_pool)).toEqual([`unranked:${TRIAL}`]);
    // The Ranked fetch is unchanged: no p_pool at all (the server reads that as the Ranked lane).
    await fetchPoolRuns(api, { setId: 'set2', patchPrefix: '0.1.0+', random: () => 0.5, band: null }, new AbortController().signal, { rpcMissing: false });
    expect('p_pool' in seen[1]!).toBe(false);
    // A server without the RPC: a trial lane comes back empty rather than through the board listing.
    const missing: PoolApi = { ...api, async sample() { return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }; } };
    expect((await fetchPoolRuns(missing, { setId: 'set2', patchPrefix: '0.1.0+', random: () => 0.5, pool: trialPoolId(TRIAL) }, new AbortController().signal, { rpcMissing: false })).runs).toEqual([]);
  });

  it('registers whole runs only, once per trial while fresh, again once stale; a second caller joins the fetch', async () => {
    const h = harness(async () => ({ path: 'rpc', runs: [run('T0', HEROES[0]!, 1, TRIAL), run('T1', HEROES[1]!, 2, TRIAL), { ...run('Cut', HEROES[2]!, 3, TRIAL), waves: 9 }] }));
    const [a, b] = await Promise.all([h.pool.ensure(trialPoolId(TRIAL), 'set2'), h.pool.ensure(trialPoolId(TRIAL), 'set2')]);
    expect(a).toEqual({ status: 'ready', runs: 2, runsDropped: 1 });
    expect(b).toBe(a);
    expect(h.asked).toEqual([trialPoolId(TRIAL)]);
    await h.pool.ensure(trialPoolId(TRIAL), 'set2');
    expect(h.asked.length).toBe(1);
    h.advance(TRIAL_POOL_STALE_MS);
    await h.pool.ensure(trialPoolId(TRIAL), 'set2');
    expect(h.asked.length).toBe(2);
    expect(OPPONENT_POOL.filter((s) => s.author === 'Cut')).toEqual([]);
  });

  it('a fetch that never answers gives up after its budget and never rejects', async () => {
    const h = harness(() => new Promise<PoolFetch>(() => { /* never */ }));
    const p = h.pool.ensure(trialPoolId(TRIAL), 'set2');
    h.advance(TRIAL_POOL_TIMEOUT_MS);
    expect(await p).toEqual({ status: 'failed', runs: 0, runsDropped: 0 });
    expect(h.pool.state(trialPoolId(TRIAL)).status).toBe('idle');
  });

  it('end to end: the trial\'s runs sit at its own tables, never at a Ranked table', async () => {
    registerOpponentRuns(Array.from({ length: 9 }, (_, i) => snaps(`R${i}`, HEROES[3 + i]!, 200 + i)));
    const h = harness(async () => ({ path: 'rpc', runs: [run('T0', HEROES[0]!, 1, TRIAL), run('T1', HEROES[1]!, 2, TRIAL), run('T2', HEROES[2]!, 3, TRIAL)] }));
    await h.pool.ensure(trialPoolId(TRIAL), 'set2');
    const me = HEROES[HEROES.length - 1]!;
    for (let seed = 1; seed <= 30; seed++) {
      const ranked = createRunLobby(seed, me, {}, 'set2');
      resetLobbyDrivers(ranked.seats);
      expect(ranked.seats.some((s) => s.label.startsWith('T')), `ranked seed ${seed}`).toBe(false);
      const trial = createRunLobby(seed, me, {}, 'set2', { preferUnranked: { trialId: TRIAL } });
      resetLobbyDrivers(trial.seats);
      for (const t of ['T0', 'T1', 'T2']) expect(trial.seats.map((s) => s.label), `trial seed ${seed}`).toContain(t);
    }
  });
});
