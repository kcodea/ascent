import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { STUB, STUB_V2, readMigration, readMigrationV2 } from './analyticsDb';

/**
 * SHOP TIER BY ROUND, EXECUTED (supabase/migrations/2026-12-10-analytics-tier-curve.sql; owner 2026-12-10): the average
 * tier per round for all runs, winners, the top 4 and the bottom 4, on the Balance field's own filters, service_role only.
 */
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const CLAUDE = '00000000-0000-0000-0000-0000000000ee';
const MIGRATION = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/2026-12-10-analytics-tier-curve.sql', import.meta.url)), 'utf8');

const row = (user: string, place: number, tiers: string, extra = "false, 'set2', now() - interval '2 days'") =>
  `('${user}', 'warden', '{mode:lobby}', 'ladder', ${place}, ${extra}, '${tiers}')`;
const SEED = `
  insert into auth.users (id, created_at, is_anonymous) values ('${A}', now(), false), ('${B}', now(), false), ('${CLAUDE}', now(), true);
  insert into public.profiles (user_id, author) values ('${A}', 'Kevin'), ('${B}', 'Bee'), ('${CLAUDE}', 'Claudebot3');
  alter table public.run_telemetry add column if not exists tier_by_wave jsonb;
  insert into public.run_telemetry (user_id, hero_id, hero_offer, source, placement, unrated, set_id, created_at, tier_by_wave) values
    ${row(A, 1, '[null, 1, 2, 3]')},
    ${row(B, 3, '[null, 1, 2, 2]')},
    ${row(B, 6, '[null, 1, 1]')},
    -- filtered out: unrated, another set, the Claudebot, a row with no tier series
    ${row(A, 8, '[null, 1, 1, 1]', "true, 'set2', now()")},
    ${row(A, 8, '[null, 1, 1, 1]', "false, 'set3', now()")},
    ${row(CLAUDE, 8, '[null, 1, 1, 1]')},
    ('${A}', 'warden', '{mode:lobby}', 'ladder', 2, false, 'set2', now(), null);
`;

let db: PGlite;
async function as<T>(role: 'anon' | 'authenticated' | 'service_role', sql: string): Promise<T[]> {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}`);
    const r = await db.query<T>(sql);
    await db.exec('commit');
    return r.rows;
  } catch (e) { await db.exec('rollback'); throw e; }
}
type Json = Record<string, any>;
const call = async (mode = 'ranked', set: string | null = 'set2'): Promise<Json> =>
  (await as<{ j: Json }>('service_role', `select public.analytics_tiers(current_date - 29, null, 'UTC', '${mode}', ${set ? `'${set}'` : 'null'}) as j`))[0]!.j;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(STUB_V2);
  await db.exec(SEED);
  await db.exec(readMigration());
  await db.exec(readMigrationV2());
  for (let i = 0; i < 2; i++) await db.exec(MIGRATION); // idempotent
}, 60_000);
afterAll(async () => { await db.close(); });

describe('analytics_tiers: shop tier by round', () => {
  it('averages the tier per round for all runs, wins, the top 4 and the bottom 4; a run counts only in rounds it played', async () => {
    const j = await call();
    expect(j).toMatchObject({ mode: 'ranked', set: 'set2', runs: 3, wins: 1, top4: 2, bottom4: 1 });
    // [round, runs, avgTier, winRuns, winAvg, top4Runs, top4Avg, bottom4Runs, bottom4Avg]
    expect(j.rounds).toEqual([
      [1, 3, 1, 1, 1, 2, 1, 1, 1],
      [2, 3, 1.667, 1, 2, 2, 2, 1, 1],
      [3, 2, 2.5, 1, 3, 2, 2.5, 0, null], // the 6th place run was out by round 3
    ]);
  });
  it('takes the Balance field\'s filters: unrated, all sets', async () => {
    expect((await call('unrated')).runs).toBe(1);
    expect((await call('all', null)).runs).toBe(5); // + the unrated row and the set 3 row; never the Claudebot or the row with no series
  });
  it('is service_role only, SECURITY DEFINER with a pinned search_path', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(as(role, "select public.analytics_tiers(null, null, 'UTC', 'ranked', null)")).rejects.toThrow(/permission denied/);
      await expect(as(role, "select analytics.tiers(null, null, 'UTC', 'ranked', null)")).rejects.toThrow(/permission denied/);
    }
    const p = (await db.query<{ prosecdef: boolean; proconfig: string[] | null }>("select prosecdef, proconfig from pg_proc where proname = 'analytics_tiers'")).rows[0]!;
    expect(p.prosecdef).toBe(true);
    expect(p.proconfig?.some((c) => c.startsWith('search_path='))).toBe(true);
  });
});
