import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROUND_SETS_LAST_ROUND, ROUND_SETS_VERSION, STRENGTH_REF_VERSION, runRoundScoresOf, type RunRoundBoard } from './boardStrength';
import { STRENGTH_BANDS, runInStrengthBand, type StrengthBand } from './strengthBands';
import { RANK_MEDALS } from '../rank';

/**
 * THE MEDALS MATCH ON MID GAME STRENGTH AND FINAL BOARD STRENGTH, IN THE DATABASE (owner 2026-12-01: "we will use
 * these two scores to redo matchmaking ranks bronze through ascendant", "use this draft"; R-LOBBY-23;
 * supabase/migrations/2026-12-11-round-score-bands.sql).
 *
 * The database must hold exactly the two numbers `runRoundScoresOf` gives for every recorded game, and for every
 * medal the draw must return exactly the games `runInStrengthBand` lets in: a game with a Final Board Strength by the
 * two caps alone, any other game by the earlier limits.
 */
const root = join(__dirname, '../../../..');
const read = (f: string): string => readFileSync(join(root, 'supabase/migrations', f), 'utf8');
const CHAIN = [
  '2026-09-29-pool-whole-runs.sql', '2026-09-30-board-strength.sql', '2026-09-30-weighted-strength.sql',
  '2026-10-03-final-board-strength.sql', '2026-10-06-weighted-strength-again.sql', '2026-10-06-early-late-strength.sql',
  '2026-10-09-strength-overall-caps.sql', '2026-10-17-pool-empty-boards.sql', '2026-11-07-pool-refresh-off-upload.sql',
  '2026-11-08-pool-runs-delta.sql',
].map(read);
const LATER = ['2026-11-22-pool-rolling-window.sql', '2026-11-23-strength-v2.sql', '2026-11-24-strength-peak-cap.sql',
  '2026-11-25-strength-peak-from-round-4.sql', '2026-11-26-pool-board-scores.sql'];
const ROUNDS = '2026-12-11-round-score-bands.sql';

const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create table public.boards (
    id uuid primary key default gen_random_uuid(), patch text not null, wave int not null, hero_id text not null,
    power int not null, rating real, origin text, author text, tribes text[], captured_at date, seed bigint,
    snapshot jsonb not null, created_at timestamptz default now(), user_id uuid, unrated boolean not null default false);
  alter table public.boards enable row level security;
  create policy "read boards" on public.boards for select using (true);
  grant usage on schema public to anon, authenticated;
  grant select on public.boards to anon, authenticated;
  create schema extensions;
  create extension pgcrypto with schema extensions;
`;
const HUB_STUB = `
  create function public.session_cf__key_ok(p_key text) returns boolean language sql stable as 'select true';
  create function public.pool_mirror_version(p_key text) returns text language sql stable as 'select null::text';
  create function public.pool_mirror_index(p_key text)
  returns table (run_id bigint, run_key text, author text, user_id uuid, wave_count int, set_id text, patch_prefix text,
                 pool_id text, strength text, strength_early text, strength_late text, rev text)
  language plpgsql stable as 'begin return; end';
  create schema if not exists ops;
  create function ops.pool_digest(p_params jsonb) returns jsonb language sql as 'select null::jsonb';
`;

const V2 = STRENGTH_REF_VERSION;
const SETS = ROUND_SETS_VERSION;
const LAST = ROUND_SETS_LAST_ROUND;

/** One recorded game. `wins(round)` = the round score its board of that round carries (null = uploaded without one);
 *  `hole` = a round with no board at all (an old recording); `v2` false = no board strength scores either. */
interface Fixture { seed: number; last: number; empty: number[]; hole?: number; wins: (round: number) => number | null; ref?: string; v2?: boolean }
const w101 = (n: number): number => ((n % 101) + 101) % 101; // 0..100
const raw4 = (n: number): number => (((n % 97) + 97) % 97) / 100;
const FIXTURES: Fixture[] = [
  // 36 ordinary games ending on rounds 7 to 18: some end before round 9 (no Mid Game Strength), some go past round 15
  // (the final board is the round 15 board), one in nine has an empty board somewhere.
  ...Array.from({ length: 36 }, (_, i): Fixture => {
    const seed = i + 1;
    return { seed, last: 7 + (i % 12), empty: i % 9 === 4 ? [7 + (i % 3)] : [], wins: (round) => w101(seed * 37 + round * 11 + (seed % 5) * round) };
  }),
  // Edges, by hand.
  { seed: 101, last: 9, empty: [], wins: (round) => (round === 7 ? 50 : round === 8 ? 90 : round === 9 ? 100 : 5) },   // the owner's example: 80
  { seed: 102, last: 12, empty: [], wins: (round) => (round === 8 ? null : 40) },                                       // round 8 not scored: no scores at all
  { seed: 103, last: 12, empty: [], wins: (round) => (round === 12 ? null : 40) },                                      // the final board not scored: none
  { seed: 104, last: 12, empty: [], wins: (round) => (round <= 6 ? null : 33) },                                        // rounds 1-6 are never read
  { seed: 105, last: 12, empty: [], hole: 8, wins: () => 60 },                                                          // a hole at round 8: final only
  { seed: 106, last: 16, empty: [], hole: 15, wins: () => 60 },                                                         // a hole where the final board is read: none
  { seed: 107, last: 12, empty: [], wins: () => 60, ref: 'set2-rounds-v0' },                                            // scored against older sets: none
  { seed: 108, last: 10, empty: [10], wins: () => 70 },                                                                 // an empty final board: 0
  { seed: 109, last: 10, empty: [], wins: () => 20, v2: false },                                                        // round scores but no board strength scores
  { seed: 110, last: 10, empty: [], wins: () => null },                                                                 // board strength scores but no round scores
  { seed: 111, last: 9, empty: [], wins: (round) => (round === 7 ? 40 : round === 8 ? 40 : 41) },                       // sum 121: 40.33 -> 40
  { seed: 112, last: 9, empty: [], wins: (round) => (round === 7 ? 40 : 41) },                                          // sum 122: 40.67 -> 41
];

let db: PGlite;
const rows = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
const one = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await rows<T>(sql, params))[0]!;
const drain = async (): Promise<void> => { expect((await one<{ n: number }>('select public.pool_refresh_dirty() as n')).n).toBeGreaterThanOrEqual(0); };

async function upload(f: Fixture): Promise<void> {
  const values: string[] = [];
  const params: unknown[] = [];
  for (let w = 1; w <= f.last; w++) {
    if (w === f.hole) continue;
    const empty = f.empty.includes(w);
    const snap = { v: 1, wave: w, heroId: 'h_aria', resolve: 30, tier: Math.min(6, 1 + Math.floor(w / 3)), triples: 0, tribes: [], threat: 'glass',
      power: w, seed: f.seed, origin: 'self', author: `p${f.seed}`, setId: 'set2',
      minions: empty ? [] : [{ cardId: 'pack', attack: w, health: w, keywords: [], golden: false }] };
    let carried: unknown = null;
    if (w === f.last && f.v2 !== false) {
      const rounds: Record<string, number> = {};
      for (let r = f.last + 1; r <= LAST; r++) rounds[String(r)] = raw4(f.seed * 13 + r * 7);
      carried = { ref: V2, rounds };
    }
    const scored = !empty && f.v2 !== false;
    const wins = empty || w > LAST ? null : f.wins(w);
    const k = params.length;
    params.push(w, `p${f.seed}`, f.seed, JSON.stringify(snap), scored ? raw4(f.seed * 37 + w * 11) : null, scored ? V2 : null, scored ? Math.min(w, LAST) : null,
      carried === null ? null : JSON.stringify(carried), wins, wins === null ? null : f.ref ?? SETS);
    values.push(`('0.1.0+abc', $${k + 1}, 'h_aria', 1, $${k + 2}, $${k + 3}, $${k + 4}::jsonb, $${k + 5}::numeric, $${k + 6}, $${k + 7}::smallint, $${k + 8}::jsonb, $${k + 9}::smallint, $${k + 10})`);
  }
  await db.query(`insert into public.boards (patch, wave, hero_id, power, author, seed, snapshot, strength_raw, strength_ref, strength_wave, strength_carried, round_wins, round_ref) values ${values.join(', ')}`, params);
}

/** What `runRoundScoresOf` says each game's two scores are. */
function expected(f: Fixture): { mid: number | null; final: number | null } {
  const boards: RunRoundBoard[] = [];
  for (let w = 1; w <= f.last; w++) {
    if (w === f.hole) continue;
    const empty = f.empty.includes(w);
    boards.push({ round: w, minions: empty ? 0 : 1, wins: empty || w > LAST || (f.ref !== undefined && f.ref !== SETS) ? null : f.wins(w) });
  }
  return runRoundScoresOf(boards);
}
interface Row { seed: number; strength: number | null; early: number | null; late: number | null; peak: number | null; mid: number | null; final: number | null }
const num = (v: string | null): number | null => (v === null ? null : Number(v));
const stored = async (): Promise<Map<number, Row>> => {
  const rs = await rows<{ seed: number; s: string | null; e: string | null; l: string | null; p: string | null; m: string | null; f: string | null }>(
    'select seed::int as seed, strength::text as s, strength_early::text as e, strength_late::text as l, strength_peak::text as p, strength_mid::text as m, strength_final::text as f from public.pool_runs where live and eligible order by seed');
  return new Map(rs.map((r) => [r.seed, { seed: r.seed, strength: num(r.s), early: num(r.e), late: num(r.l), peak: num(r.p), mid: num(r.m), final: num(r.f) }]));
};
const seedsOf = (rs: { run_key: string }[]): number[] => rs.map((r) => Number(r.run_key.split('|')[2])).sort((a, b) => a - b);
const keys = async (args: string): Promise<number[]> =>
  seedsOf(await rows<{ run_key: string }>(`select run_key from public.pool_runs_sample_keys(p_limit => 300, p_set => 'set2', p_seed => 'z'${args})`));
/** A band as the client sends it (poolFetch.ts): the earlier limits, then the two round score caps. */
const argsOf = (b: StrengthBand): string => [
  `p_strength_min => ${b.min}`, `p_strength_max => ${b.max}`,
  ...(typeof b.earlyWeight === 'number' ? [`p_early_weight => ${b.earlyWeight}`] : []),
  ...(typeof b.overallCap === 'number' ? [`p_strength_cap => ${b.overallCap}`] : []),
  ...(typeof b.peakCap === 'number' ? [`p_peak_cap => ${b.peakCap}`] : []),
  ...(typeof b.midCap === 'number' ? [`p_mid_cap => ${b.midCap}`] : []),
  ...(typeof b.finalCap === 'number' ? [`p_final_cap => ${b.finalCap}`] : []),
].map((a) => `, ${a}`).join('');

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(STUB);
  for (const sql of CHAIN) await db.exec(sql);
  await db.exec(HUB_STUB);
  for (const f of LATER) await db.exec(read(f));
  await db.exec(read(ROUNDS));
  await db.exec(read(ROUNDS)); // idempotent
  for (const f of FIXTURES) await upload(f);
  await drain();
}, 240_000);
afterAll(async () => { await db?.close(); });

describe('Mid Game Strength and Final Board Strength in the database (R-LOBBY-23)', () => {
  it('parity: every recorded game\'s two scores equal runRoundScoresOf', async () => {
    const got = await stored();
    expect(got.size).toBe(FIXTURES.length);
    for (const f of FIXTURES) {
      const want = expected(f);
      expect({ mid: got.get(f.seed)!.mid, final: got.get(f.seed)!.final }, `game ${f.seed} (last round ${f.last})`).toEqual(want);
    }
    // The fixture covers every shape: games with both numbers, with the final one only, and with none.
    const all = [...got.values()];
    expect(all.filter((r) => r.mid !== null && r.final !== null).length).toBeGreaterThan(20);
    expect(all.filter((r) => r.mid === null && r.final !== null).length).toBeGreaterThan(3);
    expect(all.filter((r) => r.final === null).length).toBeGreaterThan(3);
  });

  it('the named edges', async () => {
    const got = await stored();
    const at = (seed: number): { mid: number | null; final: number | null } => ({ mid: got.get(seed)!.mid, final: got.get(seed)!.final });
    expect(at(101)).toEqual({ mid: 80, final: 100 });   // 50, 90, 100 -> 80; the final board is the round 9 board
    expect(at(102)).toEqual({ mid: null, final: null }); // a Mid Game round is not scored
    expect(at(103)).toEqual({ mid: null, final: null }); // the final board is not scored
    expect(at(104)).toEqual({ mid: 33, final: 33 });     // rounds 1 to 6 are never read
    expect(at(105)).toEqual({ mid: null, final: 60 });   // no board on round 8: judged on the final board alone
    expect(at(106)).toEqual({ mid: null, final: null }); // went past round 15 and has no round 15 board
    expect(at(107)).toEqual({ mid: null, final: null }); // scored against other sets
    expect(at(108)).toEqual({ mid: 70, final: 0 });      // an empty final board scores 0
    expect(at(111).mid).toBe(40);
    expect(at(112).mid).toBe(41);
    // A game that went past round 15 is read at round 15, never at its last round.
    const long = FIXTURES.find((f) => f.last > 15 && !f.empty.length && f.seed < 100)!;
    expect(at(long.seed).final).toBe(long.wins(15));
    // A game that ended before round 9 has a Final Board Strength and no Mid Game Strength.
    const short = FIXTURES.find((f) => f.last === 8 && !f.empty.length)!;
    expect(at(short.seed)).toEqual({ mid: null, final: short.wins(8) });
  });

  it('every medal: the draw returns exactly the games runInStrengthBand lets in', async () => {
    const got = [...(await stored()).values()];
    for (const medal of RANK_MEDALS) {
      const band = STRENGTH_BANDS[medal];
      const want = got.filter((r) => runInStrengthBand(r, band)).map((r) => r.seed).sort((a, b) => a - b);
      expect(await keys(band ? argsOf(band) : ''), medal).toEqual(want);
      if (band) {
        expect(want.length, `${medal} seats some games`).toBeGreaterThan(0);
        expect(want.length, `${medal} leaves some games out`).toBeLessThan(got.length);
        const viaSample = seedsOf(await rows<{ run_key: string }>(`select run_key from public.pool_runs_sample(p_limit => 300, p_set => 'set2', p_seed => 'z'${argsOf(band)})`));
        expect(viaSample, `${medal} (whole-run sample)`).toEqual(want);
      }
    }
  });

  it('a game with a Final Board Strength is judged by the two caps ALONE; one without, by the earlier limits', async () => {
    const got = await stored();
    // 109: round scores (20 everywhere) and no board strength at all. Under the caps it is in, whatever else is asked.
    expect(got.get(109)).toMatchObject({ strength: null, mid: 20, final: 20 });
    expect(await keys(', p_strength_min => 0, p_strength_max => 20, p_early_weight => 1, p_strength_cap => 40, p_peak_cap => 90, p_mid_cap => 40, p_final_cap => 40')).toContain(109);
    expect(await keys(', p_mid_cap => 19, p_final_cap => 40')).not.toContain(109);
    expect(await keys(', p_mid_cap => 40, p_final_cap => 19')).not.toContain(109);
    expect(await keys(', p_mid_cap => 20, p_final_cap => 20')).toContain(109); // exactly the cap is in
    expect(await keys(', p_final_cap => 20')).toContain(109);                  // one cap alone
    // Without the two caps the same game is unscored and out of any banded draw, as before.
    expect(await keys(', p_strength_min => 0, p_strength_max => 100')).not.toContain(109);
    // 110: board strength and no round scores. The caps do not judge it: the earlier limits do.
    expect(got.get(110)!.final).toBeNull();
    expect(got.get(110)!.strength).not.toBeNull();
    const s = got.get(110)!.strength!;
    expect(await keys(`, p_strength_cap => ${s}, p_mid_cap => 0, p_final_cap => 0`)).toContain(110);
    expect(await keys(`, p_strength_cap => ${s - 1}, p_mid_cap => 100, p_final_cap => 100`)).not.toContain(110);
    // A game with no Mid Game Strength is judged on its final board alone.
    expect(got.get(105)).toMatchObject({ mid: null, final: 60 });
    expect(await keys(', p_mid_cap => 0, p_final_cap => 60')).toContain(105);
    expect(await keys(', p_mid_cap => 100, p_final_cap => 59')).not.toContain(105);
  });

  it('without the two caps the draw is the one it was: same games, same order', async () => {
    const order = async (args: string): Promise<string[]> =>
      (await rows<{ run_key: string }>(`select run_key from public.pool_runs_sample_keys(p_limit => 300, p_set => 'set2', p_seed => 'z'${args})`)).map((r) => r.run_key);
    expect(await order(', p_mid_cap => null, p_final_cap => null')).toEqual(await order(''));
    const legacy = ', p_strength_min => 0, p_strength_max => 50, p_early_weight => 0.6, p_strength_cap => 75, p_peak_cap => 90';
    expect(await order(`${legacy}, p_mid_cap => null, p_final_cap => null`)).toEqual(await order(legacy));
    // The capped draw keeps the open draw's order for the games it keeps.
    const open = await order('');
    const capped = await order(', p_mid_cap => 55, p_final_cap => 55');
    expect(capped.length).toBeGreaterThan(0);
    expect(capped).toEqual(open.filter((k) => capped.includes(k)));
  });

  it('the two scores ride both answers', async () => {
    const got = await stored();
    for (const fn of ['pool_runs_sample_keys', 'pool_runs_sample']) {
      const rs = await rows<{ run_key: string; m: string | null; f: string | null }>(`select run_key, strength_mid::text as m, strength_final::text as f from public.${fn}(p_limit => 300, p_set => 'set2', p_seed => 'z')`);
      expect(rs.length).toBe(got.size);
      for (const r of rs) {
        const seed = Number(r.run_key.split('|')[2]);
        expect({ mid: num(r.m), final: num(r.f) }, `${fn} game ${seed}`).toEqual({ mid: got.get(seed)!.mid, final: got.get(seed)!.final });
      }
    }
  });

  it('one signature each: a call with the eleven older arguments still resolves', async () => {
    const n = await rows<{ proname: string; n: number }>(
      "select proname, count(*)::int as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and proname in ('pool_runs_sample', 'pool_runs_sample_keys', 'pool_runs__pick') group by 1 order by 1");
    expect(n).toEqual([{ proname: 'pool_runs__pick', n: 1 }, { proname: 'pool_runs_sample', n: 1 }, { proname: 'pool_runs_sample_keys', n: 1 }]);
    const old = await rows("select run_key from public.pool_runs_sample_keys(p_limit => 5, p_set => 'set2', p_patch_prefix => null, p_exclude_user => null, p_seed => 'z', p_strength_min => 0, p_strength_max => 100, p_pool => null, p_early_weight => 1, p_strength_cap => 100, p_peak_cap => 100)");
    expect(old).toHaveLength(5);
  });

  it('grants: a session may call the draw, the bare public key may not; nobody outside may rate the games', async () => {
    const can = async (role: string, sig: string): Promise<boolean> => (await one<{ ok: boolean }>('select has_function_privilege($1, $2, \'execute\') as ok', [role, sig])).ok;
    const args = 'int, text, text, uuid, text, numeric, numeric, text, numeric, numeric, numeric, numeric, numeric';
    for (const fn of ['pool_runs_sample', 'pool_runs_sample_keys', 'pool_runs__pick']) {
      expect(await can('authenticated', `public.${fn}(${args})`), fn).toBe(true);
      expect(await can('anon', `public.${fn}(${args})`), fn).toBe(false);
    }
    for (const role of ['anon', 'authenticated']) {
      expect(await can(role, 'public.pool_round_scores()'), role).toBe(false);
      expect(await can(role, 'public.pool_strength_refresh(text[], text[], bigint[])'), role).toBe(false);
    }
  });

  it('the hub mirror carries the two scores, and its version moves when one does', async () => {
    const idx = await rows<{ run_key: string; strength_mid: string | null; strength_final: string | null }>("select run_key, strength_mid, strength_final from public.pool_mirror_index('k') order by run_id");
    const got = await stored();
    expect(idx).toHaveLength(FIXTURES.length);
    for (const r of idx) {
      const seed = Number(r.run_key.split('|')[2]);
      expect({ mid: num(r.strength_mid), final: num(r.strength_final) }).toEqual({ mid: got.get(seed)!.mid, final: got.get(seed)!.final });
    }
    const version = async (): Promise<string> => (await one<{ v: string }>("select public.pool_mirror_version('k') as v")).v;
    const v0 = await version();
    await db.query('update public.pool_runs set strength_final = 12 where seed = 5');
    const v1 = await version();
    expect(v1).not.toBe(v0);
    // The two numbers never trade places in the hash: a mid of 12 with no final is not a final of 12 with no mid.
    await db.query('update public.pool_runs set strength_mid = 12, strength_final = null where seed = 105');
    const a = await version();
    await db.query('update public.pool_runs set strength_mid = null, strength_final = 12 where seed = 105');
    expect(await version()).not.toBe(a);
    await db.query('select public.pool_strength_refresh(null, null, null)');
    expect(await version()).toBe(v0);
  });

  it('the pool digest draws with the caps it is given', async () => {
    const digest = async (params: Record<string, unknown>): Promise<number[]> =>
      ((await one<{ d: { rows: { run_id: number }[] } }>('select ops.pool_digest($1::jsonb) as d', [JSON.stringify(params)])).d.rows.map((r) => Number(r.run_id))).sort((a, b) => a - b);
    const ids = async (args: string): Promise<number[]> =>
      (await rows<{ run_id: string }>(`select run_id from public.pool_runs_sample_keys(p_limit => 300, p_set => 'set2', p_seed => 'z'${args})`)).map((r) => Number(r.run_id)).sort((a, b) => a - b);
    expect(await digest({ p_limit: 300, p_set: 'set2', p_seed: 'z', p_mid_cap: 55, p_final_cap: 55 })).toEqual(await ids(', p_mid_cap => 55, p_final_cap => 55'));
    expect(await digest({ p_limit: 300, p_set: 'set2', p_seed: 'z' })).toEqual(await ids(''));
  });

  it('a board upload carries its round score, and the next refresh rates the game', async () => {
    await upload({ seed: 201, last: 9, empty: [], wins: (round) => 10 + round });
    await drain();
    expect(await one('select strength_mid::int as mid, strength_final::int as final from public.pool_runs where seed = 201')).toEqual({ mid: 18, final: 19 });
    // Re-scoring the boards moves the numbers on the next refresh.
    await db.query("update public.boards set round_wins = 90 where seed = 201 and wave = 9");
    await db.query('select public.pool_strength_refresh(null, null, null)');
    expect(await one('select strength_mid::int as mid, strength_final::int as final from public.pool_runs where seed = 201')).toEqual({ mid: 42, final: 90 }); // 17, 18, 90: 41.67 -> 42
    await db.query('delete from public.boards where seed = 201');
    await drain();
  });

  it('text parity: the two picking blocks are identical and carry the caps', () => {
    const sql = read(ROUNDS);
    const block = (fn: string): string => {
      const body = sql.slice(sql.indexOf(`create or replace function public.${fn}(`));
      return body.slice(body.indexOf('  select min(r.id), max(r.id) into lo, hi'), body.indexOf('  end if;\n', body.indexOf('while coalesce(array_length')) + 10)
        .replace('then return; end if;', "then return '{}'; end if;");
    };
    expect(block('pool_runs_sample')).toBe(block('pool_runs__pick'));
    expect(block('pool_runs__pick')).toContain('r.strength_final <= p_final_cap');
    expect(block('pool_runs__pick')).toContain('r.strength_mid <= p_mid_cap');
    expect(block('pool_runs__pick')).toContain('r.strength_peak <= p_peak_cap');
    expect(block('pool_runs__pick').match(/case when \(p_mid_cap is not null or p_final_cap is not null\) and r\.strength_final is not null/g)).toHaveLength(2);
  });

  it('an older migration re-applied AFTER this one leaves two draw signatures (older calls fail); re-applying this file repairs it', async () => {
    const count = async (fn: string): Promise<number> => (await one<{ n: number }>(
      "select count(*)::int as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and proname = $1", [fn])).n;
    const older = "select run_key from public.pool_runs_sample(p_limit => 5, p_set => 'set2', p_seed => 'z', p_strength_cap => 100)";
    const before = await stored();
    await db.exec(read('2026-11-24-strength-peak-cap.sql'));
    expect(await count('pool_runs_sample')).toBe(2);
    await expect(db.query(older)).rejects.toThrow(/not unique/);
    await db.exec(read('2026-11-25-strength-peak-from-round-4.sql'));
    await db.exec(read('2026-11-26-pool-board-scores.sql'));
    await db.exec(read(ROUNDS));
    expect([await count('pool_runs_sample'), await count('pool_runs__pick'), await count('pool_runs_sample_keys')]).toEqual([1, 1, 1]);
    expect((await rows(older)).length).toBe(5);
    expect(await stored()).toEqual(before);
  });

  it('the migration says so where the owner will read it', () => {
    expect(read(ROUNDS)).toMatch(/NEVER RE-APPLY/);
    expect(read(ROUNDS)).toMatch(/DO NOT APPLY THIS FILE ALONE/);
  });
});
