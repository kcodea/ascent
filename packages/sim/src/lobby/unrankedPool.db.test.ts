import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROUND_SETS_LAST_ROUND, ROUND_SETS_VERSION, STRENGTH_REF_VERSION } from './boardStrength';
import { STRENGTH_BANDS } from './strengthBands';
import { RANK_MEDALS } from '../rank';
import { ALL_POOLS, RANKED_POOL_ID, trialPoolId } from './unranked';

/**
 * RANKED SEATS ONLY RANKED RUNS; EVERY TRIAL HAS ITS OWN POOL, IN THE DATABASE (owner 2026-12-02: "ranked should never
 * seat unranked/trial boards ONLY ranked. yeah trials/unranked should prob get their own pool"; R-UNRANKED-05,
 * supabase/migrations/2026-12-13-unranked-own-pool.sql).
 *
 *  - a run's lane (`pool_runs.pool_id`) is read from its boards, and a run uploaded before the file is back-filled;
 *  - a draw with no pool (every client and Worker) is the Ranked lane only, for every medal's band; a trial's pool is
 *    exactly its own runs;
 *  - the window is per (set, lane): a busy trial never pushes a Ranked run out, and the other way round;
 *  - Ranked strength is ranked among Ranked runs only: trial runs do not move a single Ranked number.
 *
 * UNRANKED IS A FREE FOR ALL (owner 2026-12-03: "for unranked, i think we want it to basically be a free for all. no
 * matter what the game mode/rules/rifts/location of unranked is, it'll just pull snapshots from both unranked and ranked
 * snapshots."; R-UNRANKED-06, supabase/migrations/2026-12-16-unranked-free-for-all.sql): `p_pool = '*'` draws every
 * lane, through either sampler branch, while an absent pool stays the Ranked lane only.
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
  '2026-11-25-strength-peak-from-round-4.sql', '2026-11-26-pool-board-scores.sql', '2026-12-11-round-score-bands.sql'];
const LANES_FILE = '2026-12-13-unranked-own-pool.sql';
const FFA_FILE = '2026-12-16-unranked-free-for-all.sql';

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

const TRIAL = 'outskirts-summit';
let db: PGlite;
const rows = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
const one = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await rows<T>(sql, params))[0]!;
const drain = async (): Promise<void> => { await db.query('select public.pool_refresh_dirty()'); };
const raw4 = (n: number): number => (((n % 97) + 97) % 97) / 100;
const w101 = (n: number): number => ((n % 101) + 101) % 101;

/** One whole, fully scored game of 15 rounds (board strength v2 and round scores on every board). `queue` / `trialId`
 *  ride the snapshot exactly as the client records them (`snapshotBoard`). `boost` lifts every score (a trial's bent rules). */
async function upload(seed: number, opts: { queue?: 'unranked'; trialId?: string; boost?: number } = {}): Promise<void> {
  const values: string[] = [];
  const params: unknown[] = [];
  const boost = opts.boost ?? 0;
  for (let w = 1; w <= ROUND_SETS_LAST_ROUND; w++) {
    const snap = { v: 1, wave: w, heroId: 'h_aria', resolve: 30, tier: Math.min(6, 1 + Math.floor(w / 3)), triples: 0, tribes: [], threat: 'glass',
      power: w, seed, origin: 'self', author: `p${seed}`, setId: 'set2',
      ...(opts.queue ? { queue: opts.queue } : {}), ...(opts.trialId ? { trialId: opts.trialId } : {}),
      minions: [{ cardId: 'pack', attack: w, health: w, keywords: [], golden: false }] };
    const k = params.length;
    params.push(w, `p${seed}`, seed, JSON.stringify(snap), Math.min(0.99, raw4(seed * 37 + w * 11) + boost), STRENGTH_REF_VERSION, w,
      Math.min(100, w101(seed * 13 + w * 7) + Math.round(boost * 100)), ROUND_SETS_VERSION);
    values.push(`('0.1.0+abc', $${k + 1}, 'h_aria', 1, $${k + 2}, $${k + 3}, $${k + 4}::jsonb, $${k + 5}::numeric, $${k + 6}, $${k + 7}::smallint, $${k + 8}::smallint, $${k + 9})`);
  }
  await db.query(`insert into public.boards (patch, wave, hero_id, power, author, seed, snapshot, strength_raw, strength_ref, strength_wave, round_wins, round_ref) values ${values.join(', ')}`, params);
  await drain();
}
interface Run { seed: number; lane: string; live: boolean; strength: number | null; early: number | null; late: number | null; peak: number | null; final: number | null }
const runs = async (): Promise<Map<number, Run>> => {
  const rs = await rows<{ seed: number; lane: string; live: boolean; s: string | null; e: string | null; l: string | null; p: string | null; f: string | null }>(
    'select seed::int as seed, pool_id as lane, live, strength::text as s, strength_early::text as e, strength_late::text as l, strength_peak::text as p, strength_final::text as f from public.pool_runs where eligible order by id');
  const n = (v: string | null): number | null => (v === null ? null : Number(v));
  return new Map(rs.map((r) => [r.seed, { seed: r.seed, lane: r.lane, live: r.live, strength: n(r.s), early: n(r.e), late: n(r.l), peak: n(r.p), final: n(r.f) }]));
};
const drawn = async (fn: 'pool_runs_sample' | 'pool_runs_sample_keys', args = '', seed = 'z'): Promise<number[]> =>
  (await rows<{ run_key: string }>(`select run_key from public.${fn}(p_limit => 300, p_set => 'set2', p_seed => '${seed}'${args})`))
    .map((r) => Number(r.run_key.split('|')[2])).sort((a, b) => a - b);
const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Seeds: 1..20 Ranked, 101 an Unranked run uploaded BEFORE the file (back-filled), 102..109 this trial, 201..203 another
// trial, 301 an Unranked board with no trial id.
const RANKED = range(1, 20);
const THIS_TRIAL = [101, ...range(102, 109)];
let rankedBefore = new Map<number, Run>();

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(STUB);
  for (const sql of CHAIN) await db.exec(sql);
  await db.exec(HUB_STUB);
  for (const f of LATER) await db.exec(read(f));
  for (const s of RANKED) await upload(s);
  await upload(101, { queue: 'unranked', trialId: TRIAL }); // before the file: one lane, 'main'
  expect((await runs()).get(101)!.lane).toBe('main');
  await db.exec(read(LANES_FILE));
  await db.exec(read(LANES_FILE)); // idempotent
  const before = await runs();
  rankedBefore = new Map(RANKED.map((s) => [s, before.get(s)!]));
  for (const s of range(102, 109)) await upload(s, { queue: 'unranked', trialId: TRIAL, boost: 0.5 });
  for (const s of range(201, 203)) await upload(s, { queue: 'unranked', trialId: 'other-trial', boost: 0.5 });
  await upload(301, { queue: 'unranked' });
  await db.exec(read(FFA_FILE));
  await db.exec(read(FFA_FILE)); // idempotent
}, 300_000);
afterAll(async () => { await db?.close(); });

describe('the lane of a run (R-UNRANKED-05)', () => {
  it('Ranked and legacy runs are the Ranked lane; an Unranked run is its trial\'s lane; an older run is back-filled', async () => {
    const all = await runs();
    for (const s of RANKED) expect(all.get(s)!.lane, `ranked ${s}`).toBe(RANKED_POOL_ID);
    for (const s of THIS_TRIAL) expect(all.get(s)!.lane, `trial ${s}`).toBe(trialPoolId(TRIAL));
    for (const s of range(201, 203)) expect(all.get(s)!.lane).toBe(trialPoolId('other-trial'));
    expect(all.get(301)!.lane).toBe('unranked');
    expect(trialPoolId(TRIAL)).toBe(`unranked:${TRIAL}`);
  });
});

describe('the draw is one lane', () => {
  it('no pool = the Ranked lane only, through both samples, for every medal\'s band', async () => {
    expect(await drawn('pool_runs_sample_keys')).toEqual(RANKED);
    expect(await drawn('pool_runs_sample')).toEqual(RANKED);
    expect(await drawn('pool_runs_sample_keys', ", p_pool => 'main'")).toEqual(RANKED);
    for (const medal of RANK_MEDALS) {
      const b = STRENGTH_BANDS[medal];
      if (!b) continue;
      const args = [`, p_strength_min => ${b.min}`, `, p_strength_max => ${b.max}`,
        ...(typeof b.earlyWeight === 'number' ? [`, p_early_weight => ${b.earlyWeight}`] : []),
        ...(typeof b.overallCap === 'number' ? [`, p_strength_cap => ${b.overallCap}`] : []),
        ...(typeof b.peakCap === 'number' ? [`, p_peak_cap => ${b.peakCap}`] : []),
        ...(typeof b.midCap === 'number' ? [`, p_mid_cap => ${b.midCap}`] : []),
        ...(typeof b.finalCap === 'number' ? [`, p_final_cap => ${b.finalCap}`] : [])].join('');
      for (const seed of ['a', 'b', 'c']) {
        for (const s of await drawn('pool_runs_sample_keys', args, seed)) expect(RANKED, `${medal} ${seed}`).toContain(s);
      }
    }
  });

  it('a trial\'s pool is exactly its own runs, every one of them (the whole-shuffle branch), at any limit', async () => {
    expect(await drawn('pool_runs_sample_keys', `, p_pool => '${trialPoolId(TRIAL)}'`)).toEqual(THIS_TRIAL);
    expect(await drawn('pool_runs_sample', `, p_pool => '${trialPoolId(TRIAL)}'`)).toEqual(THIS_TRIAL);
    expect(await drawn('pool_runs_sample_keys', ", p_pool => 'unranked:other-trial'")).toEqual(range(201, 203));
    expect(await drawn('pool_runs_sample_keys', ", p_pool => 'unranked:nobody'")).toEqual([]);
    // A limit below the lane's size: a seeded subset of the lane, never a Ranked run, the same every time.
    const pick = async (seed: string): Promise<number[]> => (await rows<{ run_key: string }>(
      `select run_key from public.pool_runs_sample_keys(p_limit => 3, p_set => 'set2', p_seed => '${seed}', p_pool => '${trialPoolId(TRIAL)}')`))
      .map((r) => Number(r.run_key.split('|')[2]));
    const a = await pick('q');
    expect(a).toHaveLength(3);
    for (const s of a) expect(THIS_TRIAL).toContain(s);
    expect(await pick('q')).toEqual(a);
  });

  it.each([LANES_FILE, FFA_FILE])('the two picking blocks stay identical (the sample and the delta draw): %s', (f) => {
    const file = read(f);
    const body = (fn: string): string => {
      const start = file.indexOf(`create or replace function public.${fn}(`);
      const begin = file.indexOf('\nbegin\n', start);
      const end = fn === 'pool_runs__pick' ? file.indexOf('return picked;', begin) : file.indexOf('return query', begin);
      return file.slice(begin, end).replace(/return '\{\}';/g, 'return;').trim();
    };
    expect(body('pool_runs__pick')).toBe(body('pool_runs_sample'));
    expect(body('pool_runs__pick')).toContain("r.pool_id = coalesce(p_pool, 'main')");
  });
});

const EVERY_LANE = [...RANKED, ...THIS_TRIAL, ...range(201, 203), 301].sort((a, b) => a - b);

describe('an Unranked draw is every lane (R-UNRANKED-06)', () => {
  it('p_pool = \'*\' returns Ranked runs, this trial\'s, another trial\'s and a trial-less Unranked run (the whole-shuffle branch)', async () => {
    expect(ALL_POOLS).toBe('*');
    expect(await drawn('pool_runs_sample_keys', `, p_pool => '${ALL_POOLS}'`)).toEqual(EVERY_LANE);
    expect(await drawn('pool_runs_sample', `, p_pool => '${ALL_POOLS}'`)).toEqual(EVERY_LANE);
  });

  it('a small all-lanes draw takes the rejection branch and does not starve: full, seeded, from every lane over seeds', async () => {
    // 33 live runs over the id span, limit 4: span > 4 * limit, so the rejection sampler runs (as for Ranked).
    const pick = async (seed: string): Promise<number[]> => (await rows<{ run_key: string }>(
      `select run_key from public.pool_runs_sample_keys(p_limit => 4, p_set => 'set2', p_seed => '${seed}', p_pool => '${ALL_POOLS}')`))
      .map((r) => Number(r.run_key.split('|')[2]));
    const seen = new Set<number>();
    for (const seed of Array.from({ length: 40 }, (_, i) => `ffa${i}`)) {
      const got = await pick(seed);
      expect(got, seed).toHaveLength(4);
      for (const s of got) { expect(EVERY_LANE, seed).toContain(s); seen.add(s); }
      expect(await pick(seed), `${seed} again`).toEqual(got);
    }
    expect([...seen].some((s) => RANKED.includes(s)), 'a Ranked run').toBe(true);
    expect([...seen].some((s) => THIS_TRIAL.includes(s)), 'this trial').toBe(true);
    expect([...seen].some((s) => s >= 201), 'another trial or no trial').toBe(true);
  });

  it('a Ranked draw never returns an Unranked run: no pool and \'main\' are the Ranked lane only, at any limit or seed', async () => {
    expect(await drawn('pool_runs_sample_keys')).toEqual(RANKED);
    expect(await drawn('pool_runs_sample')).toEqual(RANKED);
    expect(await drawn('pool_runs_sample_keys', ", p_pool => 'main'")).toEqual(RANKED);
    for (const seed of ['r1', 'r2', 'r3', 'r4', 'r5']) {
      for (const s of await rows<{ run_key: string }>(`select run_key from public.pool_runs_sample_keys(p_limit => 4, p_set => 'set2', p_seed => '${seed}')`)) {
        expect(RANKED, seed).toContain(Number(s.run_key.split('|')[2]));
      }
    }
    // A named trial lane is still exactly that lane.
    expect(await drawn('pool_runs_sample_keys', `, p_pool => '${trialPoolId(TRIAL)}'`)).toEqual(THIS_TRIAL);
  });
});

describe('strength: the Ranked lane is the population', () => {
  it('trial runs (scored far stronger) move no Ranked number', async () => {
    const after = await runs();
    for (const s of RANKED) {
      const a = after.get(s)!;
      const b = rankedBefore.get(s)!;
      expect({ strength: a.strength, early: a.early, late: a.late, peak: a.peak }, `ranked ${s}`).toEqual({ strength: b.strength, early: b.early, late: b.late, peak: b.peak });
      expect(a.strength, `ranked ${s} is scored`).not.toBeNull();
    }
  });

  it('a trial run has no percentile strength but keeps its round scores; the unscored count is the Ranked lane\'s', async () => {
    const after = await runs();
    for (const s of THIS_TRIAL) {
      expect(after.get(s)!.strength, `trial ${s}`).toBeNull();
      expect(after.get(s)!.final, `trial ${s} final`).not.toBeNull();
    }
    expect((await one<{ n: number }>('select public.pool_live_unscored() as n')).n).toBe(0);
    expect((await one<{ n: number }>("select coalesce(sum(n), 0)::int as n from public.run_strength_hist")).n).toBe(RANKED.length);
  });
});

describe('the window is per (set, lane) (R-POOL-ROLLING-01)', () => {
  it('a busy trial never pushes a Ranked run out, and Ranked runs never push a trial run out', async () => {
    await db.exec("create or replace function public.pool_live_limit() returns int language sql stable as 'select 5'");
    await db.query('select public.pool_live_refresh()');
    const live = async (lane: string): Promise<number[]> =>
      (await rows<{ seed: number }>('select seed::int as seed from public.pool_runs where live and pool_id = $1 order by seed', [lane])).map((r) => r.seed);
    expect(await live(RANKED_POOL_ID)).toEqual(range(16, 20));
    expect(await live(trialPoolId(TRIAL))).toEqual(range(105, 109));
    expect(await live(trialPoolId('other-trial'))).toEqual(range(201, 203));
    // Eight more trial games: the Ranked window does not move. Five more Ranked games: the trial window does not move.
    for (const s of range(110, 117)) await upload(s, { queue: 'unranked', trialId: TRIAL });
    expect(await live(RANKED_POOL_ID)).toEqual(range(16, 20));
    expect(await live(trialPoolId(TRIAL))).toEqual(range(113, 117));
    for (const s of range(21, 25)) await upload(s);
    expect(await live(RANKED_POOL_ID)).toEqual(range(21, 25));
    expect(await live(trialPoolId(TRIAL))).toEqual(range(113, 117));
    expect(await drawn('pool_runs_sample_keys')).toEqual(range(21, 25));
  });
});
