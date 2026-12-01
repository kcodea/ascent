import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { STUB, STUB_V2, readMigration, readMigrationV2 } from './analyticsDb';

/**
 * ANCIENT PICKS BY HERO, EXECUTED (supabase/migrations/2026-12-09-analytics-ancients-by-hero.sql; owner 2026-12-01):
 * the offer, the pick and the place per hero and Ancient, on the Balance field's own filters, service_role only.
 */
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
const CLAUDE = '00000000-0000-0000-0000-0000000000ee';
const MIGRATION = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/2026-12-09-analytics-ancients-by-hero.sql', import.meta.url)), 'utf8');

const row = (user: string, hero: string, place: number, derived: string, extra = "false, 'set2', now() - interval '2 days'") =>
  `('${user}', '${hero}', '{mode:lobby}', 'ladder', ${place}, ${extra}, '${derived}')`;
const SEED = `
  insert into auth.users (id, created_at, is_anonymous) values ('${A}', now(), false), ('${B}', now(), false), ('${C}', now(), false), ('${CLAUDE}', now(), true);
  insert into public.profiles (user_id, author) values ('${A}', 'Kevin'), ('${B}', 'Bee'), ('${C}', 'Cee'), ('${CLAUDE}', 'Claudebot3');
  alter table public.run_telemetry add column if not exists derived jsonb;
  insert into public.run_telemetry (user_id, hero_id, hero_offer, source, placement, unrated, set_id, created_at, derived) values
    -- warden: offered war twice (took it once, 2nd; passed it once for time, 6th), offered war + an old row picking war with no offer
    ${row(A, 'warden', 2, '{"ancientOffer": ["war", "time", "bonds"], "ancient": {"id": "war", "heroId": "warden"}}')},
    ${row(B, 'warden', 6, '{"ancientOffer": ["war", "time", "fortune"], "ancient": {"id": "time", "heroId": "warden"}}')},
    ${row(B, 'warden', 4, '{"ancient": {"id": "war", "heroId": "warden"}}')},
    -- indy, but the pairing was Mimic-style another hero's: counted under the pairing hero (bram)
    ${row(A, 'indy', 1, '{"ancientOffer": ["genesis", "war", "time"], "ancient": {"id": "genesis", "heroId": "bram"}}')},
    -- filtered out: unrated, another set, the Claudebot, a run that never reached the awakening
    ${row(A, 'warden', 8, '{"ancientOffer": ["war", "time", "bonds"], "ancient": {"id": "war", "heroId": "warden"}}', "true, 'set2', now()")},
    ${row(C, 'warden', 8, '{"ancientOffer": ["war", "time", "bonds"], "ancient": {"id": "war", "heroId": "warden"}}', "false, 'set3', now()")},
    ${row(CLAUDE, 'warden', 8, '{"ancientOffer": ["war", "time", "bonds"], "ancient": {"id": "war", "heroId": "warden"}}')},
    ${row(C, 'warden', 7, '{}')};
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
  (await as<{ j: Json }>('service_role', `select public.analytics_ancients(current_date - 29, null, 'UTC', '${mode}', ${set ? `'${set}'` : 'null'}) as j`))[0]!.j;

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

describe('analytics_ancients: Ancient picks by hero', () => {
  it('counts offers, picks when offered, and the picked runs\' place per hero, under the pairing hero', async () => {
    const j = await call();
    expect(j).toMatchObject({ mode: 'ranked', set: 'set2', runs: 4, withOffer: 3, withPick: 4 });
    const pair = (h: string, a: string) => j.pairs.find((p: any[]) => p[0] === h && p[1] === a);
    // [hero, ancient, offered, takenWhenOffered, pickedRuns, pickedPlayers, pickedAvg, pickedTop4]
    expect(pair('warden', 'war')).toEqual(['warden', 'war', 2, 1, 2, 2, 3, 1]); // offered twice, taken once; picked twice (one old row), 2nd + 4th
    expect(pair('warden', 'time')).toEqual(['warden', 'time', 2, 1, 1, 1, 6, 0]);
    expect(pair('warden', 'fortune')).toEqual(['warden', 'fortune', 1, 0, 0, 0, null, null]);
    expect(pair('bram', 'genesis')).toEqual(['bram', 'genesis', 1, 1, 1, 1, 1, 1]);
    expect(j.pairs.some((p: any[]) => p[0] === 'indy')).toBe(false);
    const warden = j.heroes.find((h: Json) => h.id === 'warden');
    expect(warden).toMatchObject({ runs: 3, offers: 2, picked: 3, players: 2, avg: 4, top4: 0.6667 });
  });
  it('takes the Balance field\'s filters: unrated, all sets', async () => {
    expect((await call('unrated')).runs).toBe(1);
    expect((await call('all', null)).runs).toBe(6); // + the unrated row and the set 3 row; never the Claudebot or the empty row
  });
  it('is service_role only, SECURITY DEFINER with a pinned search_path', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(as(role, "select public.analytics_ancients(null, null, 'UTC', 'ranked', null)")).rejects.toThrow(/permission denied/);
      await expect(as(role, "select analytics.ancients(null, null, 'UTC', 'ranked', null)")).rejects.toThrow(/permission denied/);
    }
    const p = (await db.query<{ prosecdef: boolean; proconfig: string[] | null }>("select prosecdef, proconfig from pg_proc where proname = 'analytics_ancients'")).rows[0]!;
    expect(p.prosecdef).toBe(true);
    expect(p.proconfig?.some((c) => c.startsWith('search_path='))).toBe(true);
  });
});
