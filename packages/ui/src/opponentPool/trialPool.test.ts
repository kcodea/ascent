import { afterEach, describe, expect, it } from 'vitest';
import { ALL_POOLS, OPPONENT_POOL, UNRANKED_TRIALS, createRunLobby, playableHeroes, registerOpponentRuns, resetLobbyDrivers, trialPoolId, type BoardSnapshot } from '@game/sim';
import { fetchPoolRuns, type PoolApi, type SampleArgs, type SampleRow } from './poolFetch';
import { createTrialPool, TRIAL_POOL_STALE_MS, TRIAL_POOL_TIMEOUT_MS, unrankedPoolRequest, type TrialPoolDeps } from './trialPool';
import type { PoolFetch, PoolRun } from './poolLoader';

/**
 * THE UNRANKED POOL FETCH (R-UNRANKED-06; owner 2026-12-03: "for unranked, i think we want it to basically be a free for
 * all. no matter what the game mode/rules/rifts/location of unranked is, it'll just pull snapshots from both unranked and
 * ranked snapshots."). An Unranked game fetches EVERY lane (`p_pool = '*'`), registers it whole, and seat selection seats
 * every run of it at an Unranked table and none of its Unranked runs at a Ranked table (R-UNRANKED-05).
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
    fetchRuns: (pool, set, _signal) => { asked.push(`${pool}|${set}`); return answer(pool); },
    registerRuns: registerOpponentRuns,
    now: () => now,
    schedule: (fn, ms) => { const t = { at: now + ms, fn, live: true }; timers.push(t); return () => { t.live = false; }; },
  };
  const advance = (ms: number): void => { now += ms; for (const t of timers) if (t.live && t.at <= now) { t.live = false; t.fn(); } };
  return { pool: createTrialPool(deps), asked, advance };
}

describe('the Unranked pool fetch', () => {
  it('an Unranked game of ANY trial asks for every lane of the trial\'s set, never its own lane alone', () => {
    expect(ALL_POOLS).toBe('*');
    for (const t of UNRANKED_TRIALS) if (t.setId) expect(unrankedPoolRequest({ setId: t.setId }), t.id).toEqual({ pool: '*', setId: t.setId });
    // Whatever the Location: a trial somewhere else asks for every lane of THAT set.
    expect(unrankedPoolRequest({ setId: 'set1' })).toEqual({ pool: '*', setId: 'set1' });
    expect(unrankedPoolRequest({ setId: 'set1' }).pool).not.toBe(trialPoolId(TRIAL));
  });

  it('sends p_pool = \'*\' to the server (no fallback listing); the Ranked fetch still sends no p_pool', async () => {
    const seen: SampleArgs[] = [];
    const api: PoolApi = {
      async sample(args) { seen.push(args); return { data: [] as SampleRow[], error: null }; },
      async lightPage() { throw new Error('a named pool never lists the boards table'); },
      async boardsForSeeds() { throw new Error('a named pool never lists the boards table'); },
    };
    await fetchPoolRuns(api, { setId: 'set2', patchPrefix: '0.1.0+', random: () => 0.5, band: null, pool: ALL_POOLS }, new AbortController().signal, { rpcMissing: false });
    expect(seen.map((a) => a.p_pool)).toEqual(['*']);
    // The Ranked fetch is unchanged: no p_pool at all (the server reads that as the Ranked lane).
    await fetchPoolRuns(api, { setId: 'set2', patchPrefix: '0.1.0+', random: () => 0.5, band: null }, new AbortController().signal, { rpcMissing: false });
    expect('p_pool' in seen[1]!).toBe(false);
    // A server without the RPC: the Unranked fetch comes back empty rather than through the board listing.
    const missing: PoolApi = { ...api, async sample() { return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }; } };
    expect((await fetchPoolRuns(missing, { setId: 'set2', patchPrefix: '0.1.0+', random: () => 0.5, pool: ALL_POOLS }, new AbortController().signal, { rpcMissing: false })).runs).toEqual([]);
  });

  it('registers whole runs only, once per (pool, set) while fresh, again once stale; a second caller joins the fetch', async () => {
    const h = harness(async () => ({ path: 'rpc', runs: [run('T0', HEROES[0]!, 1, TRIAL), run('R0', HEROES[1]!, 2), { ...run('Cut', HEROES[2]!, 3, TRIAL), waves: 9 }] }));
    const [a, b] = await Promise.all([h.pool.ensure(ALL_POOLS, 'set2'), h.pool.ensure(ALL_POOLS, 'set2')]);
    expect(a).toEqual({ status: 'ready', runs: 2, runsDropped: 1 });
    expect(b).toBe(a);
    expect(h.asked).toEqual(['*|set2']);
    await h.pool.ensure(ALL_POOLS, 'set2');
    expect(h.asked.length).toBe(1);
    // Every Unranked game asks for '*': a trial in another set is its own fetch, not the set2 answer.
    await h.pool.ensure(ALL_POOLS, 'set1');
    expect(h.asked).toEqual(['*|set2', '*|set1']);
    expect(h.pool.state(ALL_POOLS, 'set1').status).toBe('ready');
    h.advance(TRIAL_POOL_STALE_MS);
    await h.pool.ensure(ALL_POOLS, 'set2');
    expect(h.asked.length).toBe(3);
    expect(OPPONENT_POOL.filter((s) => s.author === 'Cut')).toEqual([]);
  });

  it('a fetch that never answers gives up after its budget and never rejects', async () => {
    const h = harness(() => new Promise<PoolFetch>(() => { /* never */ }));
    const p = h.pool.ensure(ALL_POOLS, 'set2');
    h.advance(TRIAL_POOL_TIMEOUT_MS);
    expect(await p).toEqual({ status: 'failed', runs: 0, runsDropped: 0 });
    expect(h.pool.state(ALL_POOLS, 'set2').status).toBe('idle');
  });

  it('end to end: an Unranked table seats Ranked runs and every trial\'s runs; a Ranked table never seats an Unranked one', async () => {
    // What the all-lanes sample answers: runs of this trial, of another trial, and Ranked runs.
    const answer: PoolRun[] = [
      run('T0', HEROES[0]!, 1, TRIAL), run('T1', HEROES[1]!, 2, TRIAL),
      run('X0', HEROES[2]!, 3, 'another-trial'), run('X1', HEROES[3]!, 4, 'another-trial'),
      run('R0', HEROES[4]!, 5), run('R1', HEROES[5]!, 6), run('R2', HEROES[6]!, 7),
    ];
    const h = harness(async () => ({ path: 'rpc', runs: answer }));
    await h.pool.ensure(ALL_POOLS, 'set2');
    const me = HEROES[HEROES.length - 1]!;
    const unranked = new Set(['T0', 'T1', 'X0', 'X1']);
    for (let seed = 1; seed <= 30; seed++) {
      const ranked = createRunLobby(seed, me, {}, 'set2');
      resetLobbyDrivers(ranked.seats);
      for (const s of ranked.seats) expect(unranked.has(s.label), `ranked seed ${seed} seated ${s.label}`).toBe(false);
      const trial = createRunLobby(seed, me, {}, 'set2', { preferUnranked: { trialId: TRIAL } });
      resetLobbyDrivers(trial.seats);
      // Seven runs, seven seats: every one of them sits at the Unranked table, whatever lane it was recorded in.
      expect(trial.seats.filter((s) => s.kind === 'snapshot').map((s) => s.label).sort(), `trial seed ${seed}`).toEqual(answer.map((r) => r.key.split('|')[0]).sort());
    }
  });
});
