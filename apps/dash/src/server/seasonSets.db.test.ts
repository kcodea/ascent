import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { STUB, STUB_V2, readMigration, readMigrationV2 } from './analyticsDb';

/**
 * A SEASON READS AS ONE SET, EXECUTED (supabase/migrations/2027-01-14-analytics-season-sets.sql; owner 2026-12-27): the
 * three Balance reads take a list of set ids, and one id or none still answers as before.
 */
const A = '00000000-0000-0000-0000-00000000000a';
const sql = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../../supabase/migrations/${f}`, import.meta.url)), 'utf8');
const row = (place: number, set: string): string =>
  `('${A}', 'warden', '{mode:lobby}', 'ladder', ${place}, false, '${set}', now() - interval '2 days', '[null, 1, 2]', '{m1}', '{m1}', '{"ancientOffer": ["war", "time", "bonds"], "ancient": {"id": "war", "heroId": "warden"}}')`;

let db: PGlite;
const call = async (fn: string, set: string | null): Promise<Record<string, any>> =>
  (await db.query<{ j: Record<string, any> }>(`select public.${fn}(current_date - 29, null, 'UTC', 'ranked', ${set ? `'${set}'` : 'null'}) as j`)).rows[0]!.j;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(STUB_V2);
  await db.exec(`
    insert into auth.users (id, created_at, is_anonymous) values ('${A}', now(), false);
    insert into public.profiles (user_id, author) values ('${A}', 'Bee');
    alter table public.run_telemetry add column if not exists tier_by_wave jsonb, add column if not exists derived jsonb;
    insert into public.run_telemetry (user_id, hero_id, hero_offer, source, placement, unrated, set_id, created_at, tier_by_wave, offered_cards, bought_cards, derived) values
      ${[row(1, 'set7'), row(3, 'set8'), row(5, 'set9'), row(8, 'set2')].join(',\n      ')};`);
  await db.exec(readMigration());
  await db.exec(readMigrationV2());
  for (const f of ['2026-12-08-analytics-balance-every-row.sql', '2026-12-09-analytics-ancients-by-hero.sql', '2026-12-10-analytics-tier-curve.sql']) await db.exec(sql(f));
  for (let i = 0; i < 2; i++) await db.exec(sql('2027-01-14-analytics-season-sets.sql')); // idempotent
}, 60_000);
afterAll(async () => { await db.close(); });

describe('the Balance reads take a season', () => {
  it.each(['analytics_balance', 'analytics_ancients', 'analytics_tiers'])('%s: three places together, one alone, every set, and a bad list', async (fn) => {
    const runs = async (set: string | null) => (await call(fn, set)).runs as number;
    expect(await runs('set7,set8,set9')).toBe(3);
    expect(await runs('set8')).toBe(1);
    expect(await runs(null)).toBe(4);
    expect(await runs('set7;drop')).toBe(4); // not a list of sets: no filter, as a bad single id always was
    expect((await call(fn, 'set7,set8,set9')).set).toBe('set7,set8,set9');
  });
});
