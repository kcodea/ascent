import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { borrowSourcesOf, poolFor } from '@game/content';
import { cardsAbsentAt } from './snapshotSeats';

/**
 * THE NEWEST GAMES THAT FIT A PLACE, IN THE DATABASE (owner 2026-12-22, R-SEASON-04,
 * supabase/migrations/2027-01-10-borrow-newest.sql): newest first, only from the season's other places, only runs that never fielded a card
 * the place lacks, Ranked and live only, and a run is read again when its boards change.
 */
const root = join(__dirname, '../../../..');
const read = (f: string): string => readFileSync(join(root, 'supabase/migrations', f), 'utf8');
const CHAIN = [
  '2026-09-29-pool-whole-runs.sql', '2026-09-30-board-strength.sql', '2026-09-30-weighted-strength.sql', '2026-10-03-final-board-strength.sql',
  '2026-10-06-weighted-strength-again.sql', '2026-10-06-early-late-strength.sql', '2026-10-09-strength-overall-caps.sql',
  '2026-10-17-pool-empty-boards.sql', '2026-11-07-pool-refresh-off-upload.sql', '2026-11-08-pool-runs-delta.sql',
];
const LATER = ['2026-11-22-pool-rolling-window.sql', '2026-11-23-strength-v2.sql', '2026-11-24-strength-peak-cap.sql', '2026-11-25-strength-peak-from-round-4.sql',
  '2026-11-26-pool-board-scores.sql', '2026-12-11-round-score-bands.sql', '2026-12-13-unranked-own-pool.sql', '2026-12-16-unranked-free-for-all.sql'];
const FILE = '2027-01-10-borrow-newest.sql';
const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create table public.boards (
    id uuid primary key default gen_random_uuid(), patch text not null, wave int not null, hero_id text not null,
    power int not null, rating real, origin text, author text, tribes text[], captured_at date, seed bigint,
    snapshot jsonb not null, created_at timestamptz default now(), user_id uuid, unrated boolean not null default false);
  grant usage on schema public to anon, authenticated;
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
const plain = (tribe: string): string => poolFor('set6').buyable.find((c) => c.tribe === tribe && !c.tribe2)!.id;
let db: PGlite;
async function upload(seed: number, setId: string, late: string[], opts: { waves?: number; queue?: string } = {}): Promise<void> {
  for (let w = 1; w <= (opts.waves ?? 10); w++) {
    const minions = [plain('dragon'), ...(w >= 9 ? late : [])].map((cardId) => ({ cardId, attack: w, health: w, keywords: [], golden: false }));
    const snap = { v: 1, wave: w, heroId: 'h_aria', resolve: 30, tier: Math.min(6, 1 + Math.floor(w / 3)), triples: 0, tribes: [], threat: 'glass', power: w, seed, origin: 'self', author: `p${seed}`, setId, minions, ...(opts.queue ? { queue: opts.queue } : {}) };
    await db.query("insert into public.boards (patch, wave, hero_id, power, author, seed, snapshot) values ('0.1.0+abc', $1, 'h_aria', 1, $2, $3, $4::jsonb)", [w, `p${seed}`, seed, JSON.stringify(snap)]);
  }
  await db.query('select public.pool_refresh_dirty()');
}
const newest = async (place: 'set7' | 'set8' | 'set9', limit = 40): Promise<number[]> =>
  (await db.query<{ run_key: string }>('select run_key from public.pool_runs_newest_keys($1, $2::text[], $3::text[], $4)', [place, borrowSourcesOf(place), [...cardsAbsentAt(place)], limit])).rows.map((r) => Number(r.run_key.split('|')[2]));

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(STUB);
  for (const f of CHAIN) await db.exec(read(f));
  await db.exec(HUB_STUB);
  for (const f of LATER) await db.exec(read(f));
  await db.exec(read(FILE));
  await db.exec(read(FILE)); // idempotent
  await upload(1, 'set7', []);
  await upload(2, 'set7', [plain('beast')]);
  await upload(3, 'set7', [plain('dwarf')]);
  await upload(4, 'set8', [plain('undead')]);
  await upload(5, 'set7', [], { queue: 'unranked' });
  await upload(6, 'set7', [], { waves: 5 }); // under the 7-round floor
  await upload(7, 'set9', [plain('neutral')]);
  // Older sets' games that fit everywhere: never borrowed (owner 2026-12-22), though they are the newest of all.
  await upload(8, 'set2', []);
  await upload(9, 'set5', []);
}, 300_000);
afterAll(async () => { await db?.close(); });

describe('pool_runs_newest_keys (R-SEASON-04)', () => {
  it('newest first, the other two places only, and never a run that fielded a missing tribe on a late board', async () => {
    expect(await newest('set7')).toEqual([7]); // Cascades: no Undead, so not run 4
    expect(await newest('set8')).toEqual([7, 2, 1]); // Sunken: no Dwarves, and run 4 is its own
    expect(await newest('set9')).toEqual([4, 3, 1]); // Emberforge: no Beasts, and run 7 is its own
  });
  it('honours the limit, and answers the same from the remembered cards', async () => {
    expect(await newest('set9', 2)).toEqual([4, 3]);
    expect((await db.query<{ n: number }>('select count(*)::int as n from public.pool_run_cards')).rows[0]!.n).toBe(5);
    expect(await newest('set7')).toEqual([7]);
  });
  it('an empty list of sets lends nothing', async () => {
    expect((await db.query("select 1 from public.pool_runs_newest_keys('set8', '{}', '{}')")).rows).toEqual([]);
    expect((await db.query("select 1 from public.pool_runs_newest_keys('set8', null, '{}')")).rows).toEqual([]);
  });
  it('reads a run again when its boards change', async () => {
    await db.query("insert into public.boards (patch, wave, hero_id, power, author, seed, snapshot) select patch, 11, hero_id, power, author, seed, jsonb_set(jsonb_set(snapshot, '{wave}', '11'), '{minions,0,cardId}', to_jsonb($1::text)) from public.boards where seed = 7 and wave = 10", [plain('undead')]);
    await db.query('select public.pool_refresh_dirty()');
    expect(await newest('set7')).toEqual([]);
    expect(await newest('set8')).toEqual([7, 2, 1]);
  });
  it('a signed-in player may call it, a stranger may not, and nobody reads its memory', async () => {
    const can = async (role: string, what: string): Promise<boolean> => (await db.query<{ ok: boolean }>(`select ${what.replace('ROLE', `'${role}'`)} as ok`)).rows[0]!.ok;
    const fn = "has_function_privilege(ROLE, 'public.pool_runs_newest_keys(text, text[], text[], int, text)', 'execute')";
    expect([await can('authenticated', fn), await can('anon', fn)]).toEqual([true, false]);
    expect(await can('authenticated', "has_table_privilege(ROLE, 'public.pool_run_cards', 'select')")).toBe(false);
  });
});
