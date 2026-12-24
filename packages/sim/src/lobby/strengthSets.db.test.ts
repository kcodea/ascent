import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRENGTH_SETS } from './boardStrength';

/**
 * STRENGTH PER LOCATION, IN THE DATABASE (owner 2026-12-17: "only score cascades boards against cascades boards";
 * R-STRENGTH-SET-01; supabase/migrations/2027-01-09-strength-per-set.sql).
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
const THEN = ['2026-12-11-round-score-bands.sql', '2026-12-13-unranked-own-pool.sql', '2026-12-16-unranked-free-for-all.sql', '2026-12-31-pool-bench-conductor.sql'];
const FILE = '2027-01-09-strength-per-set.sql';
const SEASON_FILE = '2027-01-13-season-1-strength.sql';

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


let db: PGlite;
const rows = async <T>(sql: string): Promise<T[]> => (await db.query<T>(sql)).rows;
type Versions = { version: string; rounds: string };
async function upload(seed: number, set: string, v: Versions, level = seed): Promise<void> {
  for (let w = 1; w <= 12; w++) {
    const snap = { v: 1, wave: w, heroId: 'h_aria', tier: 1, seed, author: `p${seed}`, setId: set, minions: [{ cardId: 'pack', attack: w, health: w, keywords: [], golden: false }] };
    const carried = w === 12 ? JSON.stringify({ ref: v.version, rounds: { 13: level / 10, 14: level / 10, 15: level / 10 } }) : null;
    await db.query(`insert into public.boards (patch, wave, hero_id, power, author, seed, snapshot, strength_raw, strength_ref, strength_wave, strength_carried, round_wins, round_ref)
      values ('0.1.0+abc', $1::int, 'h_aria', 1, $2, $3, $4::jsonb, $5::numeric, $6, $10::smallint, $7::jsonb, $8::smallint, $9)`,
      [w, `p${seed}`, seed, JSON.stringify(snap), level / 10, v.version, carried, level * 10, v.rounds, w]);
  }
}
interface Run { seed: number; strength: number | null; mid: number | null; final: number | null }
const state = async (): Promise<Map<number, Run>> => {
  await db.exec('select public.pool_refresh_dirty(); select public.pool_strength_refresh(null, null, null); select public.pool_strength_hist_refresh();');
  return new Map((await rows<Run>('select seed::int as seed, strength::int as strength, strength_mid::int as mid, strength_final::int as final from public.pool_runs')).map((r) => [r.seed, r]));
};

describe('strength per Location in the database', () => {
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec(STUB);
    for (const sql of CHAIN) await db.exec(sql);
    await db.exec(HUB_STUB);
    for (const f of [...LATER, ...THEN]) await db.exec(read(f));
    for (const seed of [1, 2, 3]) await upload(seed, 'set2', STRENGTH_SETS.set2);
    for (const seed of [6, 7, 8]) await upload(seed, 'set5', STRENGTH_SETS.set5);
    await upload(9, 'set5', STRENGTH_SETS.set2, 9); // scored against The Outskirts: not a Cascades score
    await upload(5, 'set3', STRENGTH_SETS.set2, 5); // a Location with no reference
  }, 240_000);
  afterAll(async () => { await db.close(); });

  it('before the file a Cascades game has no scores; after it, its own, and The Outskirts\' do not move', async () => {
    const before = await state();
    expect(before.get(7)).toMatchObject({ strength: null, mid: null, final: null });
    await db.exec(read(FILE));
    await db.exec(read(FILE)); // idempotent
    const after = await state();
    for (const seed of [1, 2, 3]) { expect(after.get(seed)).toEqual(before.get(seed)); expect(after.get(seed)!.strength).not.toBeNull(); }
    for (const seed of [6, 7, 8]) expect(after.get(seed)).toMatchObject({ mid: seed * 10, final: seed * 10 });
    // Ranked among Cascades games only: the weakest of the three is as low here as the weakest Outskirts game is there.
    expect([6, 7, 8].map((s) => after.get(s)!.strength)).toEqual([1, 2, 3].map((s) => after.get(s)!.strength));
  });

  it('a Cascades board scored against The Outskirts, and a Location with no reference, count as unscored', async () => {
    const s = await state();
    expect(s.get(9)).toMatchObject({ strength: null, mid: null, final: null });
    expect(s.get(5)).toMatchObject({ strength: null, mid: null, final: null });
  });

  it('each version has its own histogram, and a served board carries its own score', async () => {
    const refs = (await rows<{ r: string }>('select distinct strength_ref as r from public.board_strength_hist order by 1')).map((x) => x.r);
    expect(refs).toEqual([STRENGTH_SETS.set2.version, STRENGTH_SETS.set5.version]);
    const served = JSON.stringify(await rows('select public.pool_board__json(b) as j from public.boards b where seed = 7 and wave = 12'));
    expect(served).toMatch(/"poolScore":\s*\{/);
    expect(JSON.stringify(await rows('select public.pool_board__json(b) as j from public.boards b where seed = 9 and wave = 12'))).not.toMatch(/"poolScore":\s*\{/);
  });

  it('naming the three Season 1 locations moves no score, and one with no scores yet stays unscored (R-SEASON-05)', async () => {
    const before = await state();
    await db.exec(read(SEASON_FILE));
    await db.exec(read(SEASON_FILE));
    await upload(4, 'set8', { version: 'unscored', rounds: 'unscored' });
    const after = await state();
    for (const [seed, r] of before) expect(after.get(seed)).toEqual(r);
    expect(after.get(4)).toMatchObject({ strength: null, mid: null, final: null });
    for (const seed of [14, 15]) await upload(seed, 'set8', { version: 'set8-v1', rounds: 'set8-rounds-v1' }, seed - 10);
    const scored = await state();
    for (const seed of [14, 15]) expect(scored.get(seed)!.strength).not.toBeNull();
    for (const [seed, r] of before) expect(scored.get(seed)).toEqual(r);
  });

  it('the versions the SQL names are the ones the game scores with', async () => {
    for (const [set, v] of Object.entries(STRENGTH_SETS)) {
      expect((await rows<{ s: string; r: string }>(`select public.strength_ref_current('${set}') as s, public.rounds_ref_current('${set}') as r`))[0]).toEqual({ s: v.version, r: v.rounds });
    }
  });
});
