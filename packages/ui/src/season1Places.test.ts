// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SETS, poolFor, type SetId } from '@game/content';
import { DEFAULT_PRACTICE_CONFIG, OPPONENT_POOL, createLobbyTable, liveSetFor, playerPracticeSetOf, runTribesForSeed, STRENGTH_SETS, strengthRefVersionOf, type BoardSnapshot } from '@game/sim';
import { pendingReveal, pendingSetId, pendingTribes } from './locationReveal/pendingLocation';
import { CASCADES, locationOfSet } from './locationReveal/locations';
import { BORROW_RUNS, OWN_ENOUGH, fetchBorrowed, fetchLivePool, livePoolPlan, newestArgs, setTakesBand } from './opponentPool/livePool';
import type { PoolApi, SampleArgs, SampleRow } from './opponentPool/poolFetch';
import type { KeyRow } from './opponentPool/poolRunCache';
import { runStrengthHistogram, strengthHistogram } from './remoteBoards';

/** SEASON 1's THREE PLACES ON SCREEN AND IN THE POOL (owner 2026-12-22, R-SEASON-02 to R-SEASON-05). */
const PLACES = ['set7', 'set8', 'set9'] as const;
const goLive = (): void => { SETS.set5.enabled = false; for (const id of PLACES) SETS[id].enabled = true; };
const oneLive = (): void => { SETS.set5.enabled = true; for (const id of PLACES) SETS[id].enabled = false; };
afterEach(() => { goLive(); vi.unstubAllEnvs(); });

const card = (tribe: string): string => poolFor('set6').buyable.find((c) => c.tribe === tribe && !c.tribe2)!.id;
const boards = (seed: number, setId: SetId, tribe: string): BoardSnapshot[] => Array.from({ length: 10 }, (_, i) => ({
  v: 1, wave: i + 1, heroId: 'warden', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1, seed, origin: 'self', author: `p${seed}`, setId, capturedAt: '2026-12-20',
  minions: [{ cardId: card(tribe), attack: 1, health: 1, keywords: [], golden: false }],
})) as unknown as BoardSnapshot[];
const row = (seed: number, setId: SetId, tribe: string): SampleRow => ({ run_key: `p${seed}|warden|${seed}`, author: `p${seed}`, user_id: null, wave_count: 10, boards: boards(seed, setId, tribe) });
const signal = new AbortController().signal;
const opts = { patchPrefix: '0.1.0+', random: () => 0.5 };
const band = { min: 0, max: 20 };
const fakeApi = (rows: (a: SampleArgs) => SampleRow[], asked: SampleArgs[] = []): PoolApi => ({
  sample: (a) => { asked.push(a); return Promise.resolve({ data: rows(a), error: null }); },
  lightPage: () => Promise.reject(new Error('unused')), boardsForSeeds: () => Promise.reject(new Error('unused')),
});

describe('one roll, one place (R-SEASON-02)', () => {
  it('the reveal, its tribes and the ranked table all read the place the seed rolls', () => {
    goLive();
    const seen = new Set<SetId>();
    for (let seed = 1; seed <= 40; seed++) {
      const place = liveSetFor(seed);
      seen.add(place);
      const s = { pendingMode: 'lobby', pendingSeed: seed, practiceDraft: DEFAULT_PRACTICE_CONFIG };
      expect(pendingSetId(s)).toBe(place);
      expect(pendingTribes(s)).toEqual(runTribesForSeed(seed, place));
      expect([...pendingTribes(s)].sort()).toEqual([...SETS[place].tribes].sort());
      if (place === 'set7') expect(pendingReveal(s)?.location.id).toBe('cascades');
    }
    expect([...seen].sort()).toEqual([...PLACES]);
    expect(createLobbyTable(7, {}, liveSetFor(7)).seats).toHaveLength(8);
  });

  it('Cascades keeps its place in both seasons, and opens the book on the season being played', () => {
    expect(locationOfSet('set5')).toBe(CASCADES);
    expect(locationOfSet('set7')).toMatchObject({ id: 'cascades', setId: 'set7' });
    expect(locationOfSet('set7')).toBe(locationOfSet('set7')); // one object, so nothing re-renders for it
  });

  it('with only Cascades live, everything answers as before', () => {
    oneLive();
    for (let seed = 1; seed <= 20; seed++) expect(pendingSetId({ pendingMode: 'lobby', pendingSeed: seed, practiceDraft: DEFAULT_PRACTICE_CONFIG })).toBe('set5');
    expect(livePoolPlan()).toEqual([{ setId: 'set5', limit: 150, band: false }]);
    expect(playerPracticeSetOf({ setId: 'set8' })).toBe('set5'); // a player never starts a game at an unreleased place
  });

  it('Practice lets a player pick a live place, and only one of those (R-SEASON-03)', () => {
    goLive();
    expect(PLACES.map((setId) => playerPracticeSetOf({ setId }))).toEqual([...PLACES]);
    expect(playerPracticeSetOf({ setId: 'set2' })).toBe('set7');
  });
});

describe('the pool with several places live (R-SEASON-04)', () => {
  it('samples each place on its own, unbanded while its games are unscored', async () => {
    goLive();
    const asked: SampleArgs[] = [];
    const got = await fetchLivePool(fakeApi((a) => [row(PLACES.indexOf(a.p_set as never) + 1, a.p_set as SetId, 'dragon')], asked), { ...opts, band }, signal, { rpcMissing: false });
    expect(asked.map((a) => [a.p_set, a.p_limit, a.p_strength_max])).toEqual(PLACES.map((p) => [p, OWN_ENOUGH, undefined]));
    expect(got.own).toEqual(new Map(PLACES.map((p) => [p, 1])));
    expect(got.runs).toHaveLength(3);
  });

  it('an empty snapshot table: every read answers nothing and seven generated seats fill each table', async () => {
    goLive();
    const none = fakeApi(() => []);
    expect((await fetchLivePool(none, { ...opts, band }, signal, { rpcMissing: false })).runs).toEqual([]);
    const store = { getMany: () => Promise.resolve(new Map()), putMany: () => Promise.resolve() };
    for (const p of PLACES) {
      const deps = { api: none, now: () => 0, store, newestKeys: () => Promise.resolve({ data: [], error: null }), boards: () => Promise.resolve({ data: [], error: null }) };
      expect((await fetchBorrowed(deps, p, opts, signal, { rpcMissing: false })).runs).toEqual([]);
      const seats = createLobbyTable(5, {}, p).seats;
      expect(seats).toHaveLength(8);
      expect(seats.filter((s) => s.kind === 'hybrid' && s.setId === p)).toHaveLength(7);
    }
  });

  it('borrows by the server\'s newest-first answer, naming the cards the place lacks', async () => {
    const asked: string[][] = [];
    const keys: KeyRow[] = [2, 1].map((n) => ({ run_id: n, run_key: `p${n}|warden|${n}`, author: `p${n}`, user_id: null, wave_count: 10, rev: 'r' }));
    const got = await fetchBorrowed({
      api: fakeApi(() => []), now: () => 0, store: { getMany: () => Promise.resolve(new Map()), putMany: () => Promise.resolve() },
      newestKeys: (a) => { asked.push([a.p_set, String(a.p_limit)]); expect(a.p_from).toEqual(['set7', 'set9']); expect(a.p_absent).toContain(card('dwarf')); expect(a.p_absent).not.toContain(card('beast')); return Promise.resolve({ data: keys, error: null }); },
      boards: (ids) => Promise.resolve({ data: ids.map((n) => ({ run_id: n, run_key: `p${n}|warden|${n}`, rev: 'r', boards: boards(n, 'set7', 'dragon') })), error: null }),
    }, 'set8', opts, signal, { rpcMissing: false });
    expect(asked).toEqual([['set8', String(BORROW_RUNS)]]);
    expect(got.runs.map((r) => r.key)).toEqual(['p2|warden|2', 'p1|warden|1']);
    for (const p of PLACES) expect(newestArgs(p, '0.1.0+').p_absent.length).toBeLessThan(3000); // the function refuses more
  });

  it('a server without the function: the season\'s other places, cut to the ones that fit', async () => {
    const asked: SampleArgs[] = [];
    const got = await fetchBorrowed({
      api: fakeApi((a) => (a.p_set === 'set7' ? [row(1, 'set7', 'beast'), row(2, 'set7', 'dwarf')] : [row(3, 'set8', 'dragon')]), asked), now: () => 0,
      store: { getMany: () => Promise.resolve(new Map()), putMany: () => Promise.resolve() },
      newestKeys: () => Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'x' } }), boards: () => Promise.reject(new Error('unused')),
    }, 'set9', opts, signal, { rpcMissing: false });
    expect(asked.map((a) => a.p_set)).toEqual(['set7', 'set8']); // never set2 or set5 (owner 2026-12-22)
    expect(got.runs.map((r) => r.key)).toEqual(['p2|warden|2', 'p3|warden|3']);
  });
});

describe('strength is a place\'s own (R-SEASON-05)', () => {
  it('a place has its own version, or none until it has 20 games, and never asks for a band', () => {
    for (const p of PLACES) {
      expect(strengthRefVersionOf(p)).toBe(p in STRENGTH_SETS ? `${p}-v1` : 'unscored');
      expect(strengthHistogram(p)).toBeNull();
      expect(runStrengthHistogram(p)).toBeNull();
      expect(setTakesBand(p)).toBe(false);
    }
    expect(setTakesBand('set2')).toBe(true);
    expect(OPPONENT_POOL).toBeTruthy();
  });
});
