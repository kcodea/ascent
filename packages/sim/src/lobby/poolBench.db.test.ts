import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROUND_SETS_LAST_ROUND, ROUND_SETS_VERSION, STRENGTH_REF_VERSION } from './boardStrength';

/**
 * BENCHED RUNS, IN THE DATABASE (R-POOL-BENCH-01, owner 2026-12-10: "We are seeing complaints about facing older
 * boards where he was much stronger before the change. Is it possible to remove any boards that contain Conductor
 * where the board strength is over 90?"; supabase/migrations/2026-12-31-pool-bench-conductor.sql).
 *
 *  - the file benches exactly the games with a board that fields Conductor, scored over 90 (round score) and was
 *    recorded before the v0.2.25 release; 90 itself, a board recorded after it, another card and an unscored board stay;
 *  - a benched game is never drawn, its place in the window is filled, and nothing is deleted;
 *  - a benched game stays out when its boards are uploaded again or the pool is rebuilt.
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
  '2026-11-25-strength-peak-from-round-4.sql', '2026-11-26-pool-board-scores.sql', '2026-12-11-round-score-bands.sql',
  '2026-12-13-unranked-own-pool.sql', '2026-12-16-unranked-free-for-all.sql'];
const BENCH_FILE = '2026-12-31-pool-bench-conductor.sql';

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

const OLD = '2026-12-04T12:00:00Z';   // before the v0.2.25 release (2026-12-05 15:58:23 UTC)
const NEW = '2026-12-06T12:00:00Z';   // after it
const LIMIT = 6;

let db: PGlite;
const rows = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
const drain = async (): Promise<void> => { await db.query('select public.pool_refresh_dirty()'); };

interface Game { at?: string; card?: string; golden?: boolean; score?: number | null; scoreAt?: number; ref?: string }
/** One whole game of 15 rounds. Every board scores 50 except round `scoreAt` (12), which fields `card` and scores `score`. */
async function upload(seed: number, g: Game = {}): Promise<void> {
  const values: string[] = [];
  const params: unknown[] = [];
  const hot = g.scoreAt ?? 12;
  for (let w = 1; w <= ROUND_SETS_LAST_ROUND; w++) {
    const minions = [{ cardId: 'pack', attack: w, health: w, keywords: [], golden: false }];
    if (w === hot && g.card) minions.push({ cardId: g.card, attack: 9, health: 9, keywords: [], golden: g.golden ?? false });
    const snap = { v: 1, wave: w, heroId: 'h_aria', resolve: 30, tier: Math.min(6, 1 + Math.floor(w / 3)), triples: 0, tribes: [],
      threat: 'glass', power: w, seed, origin: 'self', author: `p${seed}`, setId: 'set2', minions };
    const score = w === hot && g.score !== undefined ? g.score : 50;
    const k = params.length;
    params.push(w, `p${seed}`, seed, JSON.stringify(snap), 0.5, STRENGTH_REF_VERSION, w, score, score === null ? null : (g.ref ?? ROUND_SETS_VERSION), g.at ?? OLD);
    values.push(`('0.2.24+abc', $${k + 1}, 'h_aria', 1, $${k + 2}, $${k + 3}, $${k + 4}::jsonb, $${k + 5}::numeric, $${k + 6}, $${k + 7}::smallint, $${k + 8}::smallint, $${k + 9}, $${k + 10}::timestamptz)`);
  }
  await db.query(`insert into public.boards (patch, wave, hero_id, power, author, seed, snapshot, strength_raw, strength_ref, strength_wave, round_wins, round_ref, created_at) values ${values.join(', ')}`, params);
  await drain();
}
const state = async (): Promise<Map<number, { eligible: boolean; live: boolean; benched: string | null }>> =>
  new Map((await rows<{ seed: number; eligible: boolean; live: boolean; benched: string | null }>(
    'select seed::int as seed, eligible, live, benched from public.pool_runs order by id')).map((r) => [r.seed, r]));
const drawn = async (fn: 'pool_runs_sample' | 'pool_runs_sample_keys'): Promise<number[]> =>
  (await rows<{ run_key: string }>(`select run_key from public.${fn}(p_limit => 300, p_set => 'set2', p_seed => 'z')`))
    .map((r) => Number(r.run_key.split('|')[2])).sort((a, b) => a - b);

// Uploaded in this order (= id order, oldest first). Seeds 3 and 4 are the only games the owner's rule names.
const BENCHED = [3, 4];
const GAMES: [number, Game][] = [
  [1, {}],                                                   // old, no Conductor, ordinary: outside the window until a place opens
  [2, { card: 'n2_conductor', score: 95 }],                  // (a twin of 3 that is OUTSIDE the window before the file)
  [3, { card: 'n2_conductor', score: 91 }],                  // old Conductor, over 90: benched
  [4, { card: 'n2_conductor', golden: true, score: 100 }],   // a Gilded Conductor counts
  [5, { card: 'n2_conductor', score: 90 }],                  // exactly 90 is not over 90
  [6, { card: 'n2_conductor', score: 95, at: NEW }],         // recorded with today's Conductor: earned it
  [7, { card: 'attachmentconductor', score: 99 }],           // Arc Conductor is another card
  [8, { score: 99 }],                                        // strong, no Conductor
  [9, { card: 'n2_conductor', score: null }],                // no round score: not judged
  [10, { card: 'n2_conductor', score: 95, ref: 'older-rounds' }], // scored against retired round sets: not judged
];

describe('benched runs (2026-12-31-pool-bench-conductor.sql)', () => {
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec(STUB);
    for (const sql of CHAIN) await db.exec(sql);
    await db.exec(HUB_STUB);
    for (const f of LATER) await db.exec(read(f));
    await db.exec(`create or replace function public.pool_live_limit() returns int language sql immutable as 'select ${LIMIT}'`);
    for (const [seed, g] of GAMES) await upload(seed, g);
    await db.exec('select public.pool_live_refresh()');
  }, 120_000);
  afterAll(async () => { await db.close(); });

  it('before the file: the window is the newest six games, the strong old Conductor games among them', async () => {
    expect(await drawn('pool_runs_sample')).toEqual([5, 6, 7, 8, 9, 10]);
  });

  it('the file benches exactly the old Conductor games over 90, live or not', async () => {
    await db.exec(read(BENCH_FILE));
    const s = await state();
    expect([...s].filter(([, r]) => r.benched !== null).map(([seed]) => seed)).toEqual([2, ...BENCHED]);
    for (const seed of [2, ...BENCHED]) {
      expect(s.get(seed)).toMatchObject({ eligible: false, live: false });
      expect(s.get(seed)!.benched).toMatch(/^conductor-pre-0\.2\.25/);
    }
    for (const seed of [1, 5, 6, 7, 8, 9, 10]) expect(s.get(seed)).toMatchObject({ eligible: true, benched: null });
  });

  it('a benched game is never drawn, by either sampler, and the window stays full', async () => {
    await db.exec(`create or replace function public.pool_live_limit() returns int language sql immutable as 'select 8'`);
    await db.exec('select public.pool_live_refresh()');
    // Eight places, seven games left: every one of them is live and no benched game takes the eighth.
    expect(await drawn('pool_runs_sample')).toEqual([1, 5, 6, 7, 8, 9, 10]);
    expect(await drawn('pool_runs_sample_keys')).toEqual([1, 5, 6, 7, 8, 9, 10]);
  });

  it('nothing is deleted: every board of a benched game is still stored and readable by run id', async () => {
    const [{ n }] = await rows<{ n: number }>('select count(*)::int as n from public.boards where seed = any($1)', [[2, ...BENCHED]]);
    expect(n).toBe(3 * ROUND_SETS_LAST_ROUND);
    expect((await state()).size).toBe(GAMES.length);
  });

  it('a benched game stays out when a board of it is uploaded again and when the pool is rebuilt', async () => {
    await db.query(`update public.boards set power = power + 1 where seed = 3 and wave = 1`);
    await db.query(`insert into public.boards (patch, wave, hero_id, power, author, seed, snapshot)
      select patch, wave, hero_id, power, author, seed, snapshot from public.boards where seed = 4 and wave = 2`);
    await drain();
    await db.exec('select public.pool_runs_rebuild(); select public.pool_live_refresh();');
    const s = await state();
    for (const seed of [2, ...BENCHED]) expect(s.get(seed)).toMatchObject({ eligible: false, live: false });
    expect(await drawn('pool_runs_sample')).toEqual([1, 5, 6, 7, 8, 9, 10]);
  });

  it('the file is safe to apply twice, and a second card can be benched by hand with its own reason', async () => {
    await db.exec(read(BENCH_FILE));
    expect([...(await state())].filter(([, r]) => r.benched !== null).map(([seed]) => seed)).toEqual([2, ...BENCHED]);
    const [{ n }] = await rows<{ n: number }>(`select public.pool_bench_card('attachmentconductor', '2026-12-05T00:00:00Z', 90, 'test') as n`);
    expect(n).toBe(1);
    expect((await state()).get(7)).toMatchObject({ eligible: false, live: false, benched: 'test' });
    await expect(db.query(`select public.pool_bench_card('pack', now(), 0, ' ')`)).rejects.toThrow(/needs a reason/);
  });

  it('the rollback in the file header seats them again', async () => {
    await db.exec(`update public.pool_runs set benched = null where benched is not null;
      select public.pool_runs_rebuild(); select public.pool_live_refresh();`);
    await db.exec(`create or replace function public.pool_live_limit() returns int language sql immutable as 'select 500'`);
    await db.exec('select public.pool_live_refresh()');
    expect(await drawn('pool_runs_sample')).toEqual(GAMES.map(([seed]) => seed));
  });
});
