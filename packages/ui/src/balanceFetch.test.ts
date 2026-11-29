/**
 * THE BALANCE REPORT FETCH (2026-09-22) — `fetchRunTelemetry` + `fetchRunDerived` against a mocked Supabase
 * client. Pins the select ladder the report depends on: the NEWEST migration's columns (`set_id`, `source`) are
 * the FIRST thing dropped when a select errors, so a backend that has not run the 2026-09-22 migration answers
 * from the next rung instead of erroring on every rung and emptying the report; that next rung still reads the
 * stamps a new client writes INSIDE `derived` (as two scalars), so a run played on this build is stamped even
 * before the owner's migration; the flat fetch never carries a payload; and the payloads are fetched BY ID, in
 * chunks, only for the rows the report reads (review fix 2026-09-22: 16 MB of payloads used to land on the
 * title screen's frame even when the report rendered nothing).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

interface Query { table: string; select?: string; nots: [string, string, unknown][]; ins: [string, readonly unknown[]][]; limit?: number; range?: [number, number]; gte?: [string, unknown]; lt?: [string, unknown] }

const queries: Query[] = [];
let respond: (q: Query) => { data: unknown[] | null; error: unknown } = () => ({ data: [], error: null });

vi.stubEnv('VITE_SUPABASE_URL', 'http://test.local');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-key');

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      const q: Query = { table, nots: [], ins: [] };
      queries.push(q);
      // A thenable builder, like the real one: every filter returns the chain, and awaiting it runs the query.
      const chain = {
        select: (sel: string) => { q.select = sel; return chain; },
        not: (col: string, op: string, val: unknown) => { q.nots.push([col, op, val]); return chain; },
        in: (col: string, vals: readonly unknown[]) => { q.ins.push([col, vals]); return chain; },
        order: () => chain,
        limit: (n: number) => { q.limit = n; return chain; },
        range: (from: number, to: number) => { q.range = [from, to]; return chain; },
        gte: (col: string, v: unknown) => { q.gte = [col, v]; return chain; },
        lt: (col: string, v: unknown) => { q.lt = [col, v]; return chain; },
        then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(respond(q)).then(res, rej),
      };
      return chain;
    },
  }),
}));

vi.mock('./identity', () => ({
  currentUserId: () => 'me-1',
  currentIdentity: () => ({ userId: 'me-1', displayName: '', anonymous: true }),
  setIdentity: () => {},
}));

const load = async () => await import('./remoteBoards');

// The module graph behind remoteBoards (@game/sim, @game/content) is re-imported per test after `resetModules`;
// under a busy machine that alone can pass the 5 s default, so the box is wider (careerFetch pays the same).
vi.setConfig({ testTimeout: 30000 });

beforeEach(() => { queries.length = 0; respond = () => ({ data: [], error: null }); vi.resetModules(); });

const missingColumn = (col: string) => ({ data: null, error: { code: '42703', message: `column run_telemetry.${col} does not exist` } });

const FLAT = [
  { id: 12, created_at: '2026-09-22T10:00:00Z', patch: '0.1.0+bbb', author: 'Kev', player_key: 'c4ca4238a0b923820dcc509a6f75849b', content_revision: 'r2', set_id: 'set2', source: 'ladder', hero_id: 'warden', hero_offer: ['mode:lobby', 'warden', 'drakko'], won: false, wins: 3, offered_quests: [], picked_quests: [], quest_turns: {}, offered_runes: [], picked_runes: [], offered_cards: ['alley'], bought_cards: ['alley'], discover_offered_cards: [], discover_bought_cards: [], tier_by_wave: [0, 1, 2], buy_events: [{ id: 'alley', wave: 1, src: 'shop' }], placement: 2 },
  { id: 11, created_at: '2026-09-21T10:00:00Z', patch: '0.1.0+aaa', author: 'Mike', player_key: 'c81e728d9d4c2f636f067f89cc14862c', content_revision: 'r1', set_id: null, source: null, hero_id: 'drakko', hero_offer: ['mode:lobby', 'drakko'], won: true, wins: 9, offered_quests: [], picked_quests: [], quest_turns: {}, offered_runes: [], picked_runes: [], offered_cards: [], bought_cards: [], discover_offered_cards: [], discover_bought_cards: [], tier_by_wave: [0, 1], buy_events: [], placement: 1 },
];
/** The same two rows as a backend WITHOUT the 2026-09-22 columns returns them from the rung below: no `set_id` /
 *  `source`, but the stamps the new client wrote inside `derived`, read back as two scalars. Row 11 predates the
 *  client and carries neither. */
const FLAT_NO_KEY = FLAT.map(({ player_key: _k, ...rest }) => rest); // 2026-09-22 migrated, 2026-09-23 not
const FLAT_RUNG2 = FLAT.map(({ set_id: _s, source: _o, player_key: _k, ...rest }) => ({ ...rest, derived_set: rest.id === 12 ? 'set2' : null, derived_source: rest.id === 12 ? 'ladder' : null }));
const DERIVED = [
  { id: 12, derived: { contentRevision: 'r2', heroId: 'warden', mode: 'lobby', seed: 5, finalWave: 2, wins: 3, won: false, diverged: false, offers: [], acquisitions: [], gold: [], upgrades: [], combats: [], triggers: [], boards: [], playerActions: 1 } },
  { id: 99, derived: { notAPayload: true } }, // a malformed payload is dropped, never joined
];

describe('fetchRunTelemetry — the select ladder', () => {
  it('reads the stamps and the row metadata from the top rung when the backend has every column, and never a payload', async () => {
    respond = () => ({ data: FLAT, error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 5000, pageSize: 1000 });
    const rows = res.rows;
    expect(queries, 'ONE flat page (a short page ends the walk); the payloads are a separate, id-keyed fetch').toHaveLength(1);
    expect(queries[0]!.select).toContain('set_id, source, player_key');
    expect(res.playerKeyBasis, 'the top rung read the account key').toBe('playerKey');
    expect(queries[0]!.select, 'the stamps inside derived ride as two scalars, never the payload').toContain('derived_set:derived->>setId');
    expect(queries[0]!.select).not.toMatch(/(^|, )derived(,|$)/);
    expect(queries[0]!.range, 'paged with range, never limit: PostgREST caps a single query at its max-rows').toEqual([0, 999]);
    expect(queries[0]!.limit).toBeUndefined();
    expect(res).toMatchObject({ fetched: 2, truncated: false, cap: 5000, pageSize: 1000 });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: 12, createdAt: '2026-09-22T10:00:00Z', patch: '0.1.0+bbb', author: 'Kev', playerKey: 'c4ca4238a0b923820dcc509a6f75849b', contentRevision: 'r2', setId: 'set2', source: 'ladder', mode: 'lobby', heroId: 'warden', placement: 2, derived: null });
    expect(rows[1]!.playerKey).toBe('c81e728d9d4c2f636f067f89cc14862c');
    expect(rows[0]!.heroOffer, 'the mode tag is stripped back out of the offer').toEqual(['warden', 'drakko']);
    expect(rows[1]!.setId, 'a null stamp reads as absent, so the legacy rule applies').toBeUndefined();
    expect(rows[1]!.source).toBeUndefined();
  });

  it('reads the 2026-10-03 derived scalars (live final wave, capture, regime, lobby pool) as small JSON paths, never the payload', async () => {
    const regime = { bandsVersion: 'B0-30 S10-40 G20-65 P* D10-100 A20-100', strengthFormula: 'weighted', band: '0-30', bandUsed: '0-30' };
    respond = () => ({ data: [
      { ...FLAT[0], derived_final_wave: 14, derived_capture: { v: 1, tierByWave: true, choices: true }, derived_regime: regime, derived_lobby_pool: { strengthBand: '0-30', strengthBandUsed: '0-30' } },
      { ...FLAT[1], derived_final_wave: null, derived_capture: null, derived_regime: null, derived_lobby_pool: null },
    ], error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 500 });
    expect(queries[0]!.select).toContain('derived_final_wave:derived->finalWave');
    expect(queries[0]!.select).toContain('derived_capture:derived->capture');
    expect(queries[0]!.select).toContain('derived_regime:derived->regime');
    expect(res.rows[0]).toMatchObject({ finalWave: 14, capture: { v: 1, tierByWave: true, choices: true }, regime, lobbyPool: { strengthBand: '0-30' } });
    expect(res.rows[1]!.finalWave).toBeNull();
    expect(res.rows[1]!.capture, 'an old payload has no capture stamp: the reader then picks the best old source').toBeUndefined();
    expect(res.rows[1]!.regime).toBeUndefined();
  });

  it('reads the rank at game start as a JSON path (R-TELEMETRY-RANK-01); an old or malformed row reads as unknown, never crashes', async () => {
    const rank = { v: 2, medal: 'Bronze', divisionIndex: 1, division: 'Bronze II', points: 40, rating: 290, seasonId: 3 };
    // An upload from before 2026-11-28 (old 18-division ladder): read onto the MMR ladder (R-GAME-RANK-02).
    const oldRank = { v: 1, medal: 'Bronze', divisionIndex: 1, division: 'Bronze II', points: 40, rating: 140, seasonId: 3 };
    respond = () => ({ data: [
      { ...FLAT[0], derived_rank_at_start: rank },
      { ...FLAT[1], derived_rank_at_start: null },
      { ...FLAT[1], id: 99, derived_rank_at_start: { medal: 'Tin', divisionIndex: 'x' } },
      { ...FLAT[1], id: 100, derived_rank_at_start: oldRank },
    ], error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 500 });
    expect(queries[0]!.select).toContain('derived_rank_at_start:derived->rankAtStart');
    expect(res.rows[0]!.rankAtStart).toEqual(rank);
    expect(res.rows[1]!.rankAtStart, 'an old row has no rank: unknown').toBeUndefined();
    expect(res.rows[2]!.rankAtStart, 'a malformed rank is dropped, never guessed').toBeUndefined();
    expect(res.rows[3]!.rankAtStart, 'an old-ladder stamp: 140 old = 467 MMR = Bronze II 217').toEqual({ v: 2, medal: 'Bronze', divisionIndex: 1, division: 'Bronze II', points: 217, rating: 467, seasonId: 3 });
  });

  it('filters the date range ON THE SERVER: created_at >= from and < to (exclusive), on every page', async () => {
    respond = () => ({ data: FLAT, error: null });
    await (await load()).fetchRunTelemetry({ cap: 500, fromIso: '2026-11-12T05:00:00.000Z', toIso: '2026-11-20T05:00:00.000Z' });
    expect(queries[0]!.gte).toEqual(['created_at', '2026-11-12T05:00:00.000Z']);
    expect(queries[0]!.lt).toEqual(['created_at', '2026-11-20T05:00:00.000Z']);
    queries.length = 0;
    await (await load()).fetchRunTelemetry({ cap: 500 });
    expect(queries[0]!.gte, 'All time: no bound sent').toBeUndefined();
  });

  it('reads the Ancient stamps as JSON paths (R-TELEMETRY-ANCIENT-01); an old or malformed row reads as no Ancient data', async () => {
    respond = () => ({ data: [
      { ...FLAT[0], derived_ancients: true, derived_ancient: { id: 'war', heroId: 'indy', wave: 6 }, derived_ancient_offer: ['war', 'time', 'bonds'], derived_ancient_offer_wave: 6, derived_seed: 42 },
      { ...FLAT[1], derived_ancients: null, derived_ancient: null, derived_ancient_offer: null, derived_ancient_offer_wave: null, derived_seed: null },
      { ...FLAT[1], id: 98, derived_ancients: true, derived_ancient: { id: 7 }, derived_ancient_offer: ['war', 3], derived_seed: 'x' },
    ], error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 500 });
    for (const path of ['derived_ancients:derived->ancients', 'derived_ancient:derived->ancient', 'derived_ancient_offer:derived->ancientOffer', 'derived_ancient_offer_wave:derived->ancientOfferWave', 'derived_seed:derived->seed']) {
      expect(queries[0]!.select).toContain(path);
    }
    expect(res.rows[0]).toMatchObject({ ancients: true, ancient: { id: 'war', heroId: 'indy', wave: 6 }, ancientOffer: ['war', 'time', 'bonds'], ancientOfferWave: 6, seed: 42 });
    expect(res.rows[1]!.ancients, 'an old row: no data').toBeUndefined();
    expect(res.rows[1]!.ancient).toBeUndefined();
    expect(res.rows[2]!.ancients).toBe(true);
    expect(res.rows[2]!.ancient, 'a malformed pick is dropped').toBeUndefined();
    expect(res.rows[2]!.ancientOffer, 'a malformed offer is dropped').toBeUndefined();
    expect(res.rows[2]!.seed).toBeUndefined();
  });

  it('a backend WITHOUT the 2026-09-22 columns errors the first rung and answers from the second, where a stamp written inside derived still reads', async () => {
    respond = (q) => (q.select!.includes('set_id') ? missingColumn('set_id') : { data: FLAT_RUNG2, error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 500 });
    const { rows } = res;
    expect(queries, 'the player-key rung, the stamps rung, then the answer').toHaveLength(3);
    expect(queries[0]!.select).toContain('player_key');
    expect(queries[1]!.select).toContain('set_id');
    expect(queries[1]!.select).not.toContain('player_key');
    expect(queries[2]!.select).not.toContain('set_id');
    expect(queries[2]!.select, 'the rung below keeps everything older').toContain('content_revision');
    expect(queries[2]!.select).toContain('derived_source:derived->>source');
    expect(res.playerKeyBasis, 'no account key on this backend: the report counts display names and says so').toBe('displayName');
    expect(rows[0]!.playerKey).toBeNull();
    expect(rows).toHaveLength(2);
    expect(rows[0]!.setId, 'the payload stamp counts as a stamp: a run played on this build is not legacy').toBe('set2');
    expect(rows[0]!.source).toBe('ladder');
    expect(rows[1]!.setId, 'a row with neither reads as legacy').toBeUndefined();
    expect(rows[1]!.source).toBeUndefined();
  });

  it('a backend with the 2026-09-22 stamps but WITHOUT the 2026-09-23 player_key answers from the stamps rung and reports the display-name basis', async () => {
    respond = (q) => (q.select!.includes('player_key') ? missingColumn('player_key') : { data: FLAT_NO_KEY, error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 500 });
    expect(queries).toHaveLength(2);
    expect(queries[1]!.select).toContain('set_id, source');
    expect(queries[1]!.select).not.toContain('player_key');
    expect(res.playerKeyBasis).toBe('displayName');
    expect(res.rows[0]).toMatchObject({ id: 12, setId: 'set2', source: 'ladder', author: 'Kev', playerKey: null });
  });

  it('walks the whole ladder down to the original columns, dropping one migration per rung', async () => {
    respond = (q) => {
      const sel = q.select!;
      for (const col of ['set_id', 'content_revision', 'placement', 'buy_events', 'discover_offered_cards']) if (sel.includes(col)) return missingColumn(col);
      return { data: FLAT.map((r) => ({ id: r.id, created_at: r.created_at, patch: r.patch, author: r.author, hero_id: r.hero_id, hero_offer: r.hero_offer, won: r.won, wins: r.wins, offered_cards: r.offered_cards, bought_cards: r.bought_cards, tier_by_wave: r.tier_by_wave })), error: null };
    };
    const mod = await load();
    const { rows } = await mod.fetchRunTelemetry({ cap: 500 });
    expect(queries).toHaveLength(mod.BALANCE_SELECTS.length);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: 12, heroId: 'warden', mode: 'lobby', offeredCards: ['alley'], placement: undefined, derived: null });
    expect(rows[0]!.buyEvents).toBeUndefined();
    expect(rows[0]!.setId).toBeUndefined();
  });

  it('the ladder drops the newest migration first: set_id and source go before anything older, and the derived stamps travel with content_revision', async () => {
    const mod = await load();
    const rungs = mod.BALANCE_SELECTS;
    expect(rungs[0], 'the 2026-09-23 player key is the first thing dropped').toContain('set_id, source, player_key');
    for (const r of rungs.slice(1)) expect(r).not.toContain('player_key');
    expect(rungs[1]).toContain('set_id, source');
    for (const r of rungs.slice(2)) expect(r).not.toContain('set_id');
    expect(rungs[2]).toContain('content_revision');
    expect(rungs[2], 'the 2026-08-05 migration brought derived and content_revision together').toContain('derived->>setId');
    expect(rungs[3]).not.toContain('derived');
    expect(rungs[rungs.length - 1]).not.toContain('placement');
    expect(rungs[rungs.length - 1]).toContain('hero_offer');
  });
});

describe('fetchRunTelemetry — pagination and the cap (the honest-associations pass)', () => {
  const rowsOf = (n: number, from: number) => Array.from({ length: n }, (_, i) => ({ ...FLAT[0]!, id: 10000 - from - i }));

  it('pages with range until a short page and reports the exact count, untruncated', async () => {
    // 2 full pages of 3, then a page of 1: 7 rows over 3 queries, the select reused from the first page.
    respond = (q) => { const [from] = q.range!; return { data: from >= 6 ? rowsOf(1, from) : rowsOf(3, from), error: null }; };
    const res = await (await load()).fetchRunTelemetry({ cap: 100, pageSize: 3 });
    expect(queries.map((q) => q.range)).toEqual([[0, 2], [3, 5], [6, 8]]);
    expect(new Set(queries.map((q) => q.select)).size, 'one select for every page').toBe(1);
    expect(res).toMatchObject({ fetched: 7, truncated: false, cap: 100, pageSize: 3 });
    expect(res.rows).toHaveLength(7);
    expect(res.rows.map((r) => r.id).slice(0, 4)).toEqual([10000, 9999, 9998, 9997]);
  });

  it('more rows than the cap: the walk stops at the cap and says so (bounded, never an unqualified all)', async () => {
    respond = (q) => ({ data: rowsOf(3, q.range![0]), error: null }); // every page full, forever
    const res = await (await load()).fetchRunTelemetry({ cap: 6, pageSize: 3 });
    expect(queries).toHaveLength(2);
    expect(res).toMatchObject({ fetched: 6, truncated: true, cap: 6 });
  });

  it('a page that fails mid-walk keeps what landed and flags the result as truncated', async () => {
    respond = (q) => (q.range![0] >= 3 ? { data: null, error: { code: '57014', message: 'timeout' } } : { data: rowsOf(3, 0), error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 100, pageSize: 3 });
    expect(res).toMatchObject({ fetched: 3, truncated: true });
  });

  it('a page size above the cap is clamped to the cap', async () => {
    respond = () => ({ data: FLAT, error: null });
    const res = await (await load()).fetchRunTelemetry({ cap: 2, pageSize: 1000 });
    expect(queries[0]!.range).toEqual([0, 1]);
    expect(res).toMatchObject({ fetched: 2, truncated: true, pageSize: 2 });
  });
});

describe('fetchRunDerived — the payloads, by id', () => {
  it('asks for nothing when there is nothing to read', async () => {
    const m = await (await load()).fetchRunDerived([]);
    expect(m.size).toBe(0);
    expect(queries).toHaveLength(0);
  });

  it('fetches only the ids it is given, in chunks, and joins them by id, dropping a malformed payload', async () => {
    respond = (q) => ({ data: (q.ins[0]![1] as number[]).includes(12) ? DERIVED : [], error: null });
    const mod = await load();
    const ids = Array.from({ length: 2 * mod.DERIVED_CHUNK + 5 }, (_, i) => i + 1); // 12 sits in the first chunk
    const m = await mod.fetchRunDerived(ids);
    expect(queries).toHaveLength(3);
    for (const q of queries) {
      expect(q.table).toBe('run_telemetry');
      expect(q.select).toBe('id, derived');
      expect(q.ins).toHaveLength(1);
      expect(q.ins[0]![0]).toBe('id');
      expect(q.limit, 'no limit: the ids ARE the limit').toBeUndefined();
    }
    expect(queries.map((q) => q.ins[0]![1].length)).toEqual([mod.DERIVED_CHUNK, mod.DERIVED_CHUNK, 5]);
    expect(queries[0]!.ins[0]![1]).toEqual(ids.slice(0, mod.DERIVED_CHUNK));
    expect(m.get(12)?.seed).toBe(5);
    expect(m.has(99), 'a malformed payload is dropped, never joined').toBe(false);
    expect(m.size).toBe(1);
  });

  it('a backend without the derived column errors the query and the map is simply empty; the flat report stands', async () => {
    respond = () => missingColumn('derived');
    const m = await (await load()).fetchRunDerived([12, 11]);
    expect(m.size).toBe(0);
  });
});
