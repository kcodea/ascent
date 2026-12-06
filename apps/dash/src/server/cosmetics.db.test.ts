import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { STUB, STUB_V2, readMigration, readMigrationV2 } from './analyticsDb';

/**
 * COSMETICS, EXECUTED (supabase/migrations/2026-12-27-analytics-cosmetics.sql; owner 2026-12-06): pack opens in the
 * range, and every live catalog item's owners and equips now. Service role only; test accounts never count.
 */
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const CLAUDE = '00000000-0000-0000-0000-0000000000ee';
const MIGRATION = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/2026-12-27-analytics-cosmetics.sql', import.meta.url)), 'utf8');

const SEED = `
  insert into auth.users (id, created_at, is_anonymous) values ('${A}', now(), false), ('${B}', now(), false), ('${CLAUDE}', now(), true);
  insert into public.profiles (user_id, author) values ('${A}', 'Kevin'), ('${B}', 'Bee'), ('${CLAUDE}', 'Claudebot3');
  alter table public.cosmetic_catalog add column rarity text not null default 'common', add column active boolean not null default true,
    add column admin_off boolean not null default false;
  create table public.cosmetic_categories (category text primary key, enabled boolean not null default true, admin_off boolean not null default false);
  create table public.player_cosmetics (user_id uuid not null, cosmetic_id text not null, primary key (user_id, cosmetic_id));
  create table public.packs (id bigint generated always as identity primary key, user_id uuid not null, look_kind text not null, look_id text not null,
    floor_rarity text, source text not null, state text not null, price_paid int not null default 0, created_at timestamptz not null default now(),
    opened_at timestamptz, cards jsonb);

  insert into public.cosmetic_categories values ('emote', true, false), ('title', true, false), ('hidden_cat', false, false);
  insert into public.cosmetic_catalog (cosmetic_id, category, rarity, active, admin_off) values
    ('wave', 'emote', 'common', true, false), ('laugh', 'emote', 'rare', true, false), ('champ', 'title', 'epic', true, false),
    ('gone', 'emote', 'common', false, false), ('pulled', 'emote', 'common', true, true), ('nocat', 'hidden_cat', 'common', true, false);
  insert into public.player_cosmetics values ('${A}', 'wave'), ('${A}', 'champ'), ('${B}', 'wave'), ('${CLAUDE}', 'wave'), ('${CLAUDE}', 'laugh');
  insert into public.cosmetic_loadouts (user_id, slot, cosmetic_id) values ('${A}', 'emote', 'wave'), ('${CLAUDE}', 'emote', 'laugh');
  update public.profiles set equipped_title_id = 'champ' where user_id = '${A}';

  insert into public.packs (user_id, look_kind, look_id, source, state, price_paid, created_at, opened_at, cards) values
    ('${A}', 'rarity', 'rarity-epic', 'shop', 'opened', 300, now() - interval '1 day', now() - interval '1 day',
      '[{"rewardId": "wave", "rarity": "common", "duplicate": null}, {"rewardId": "champ", "rarity": "epic", "duplicate": {"aether": 20}}]'),
    ('${B}', 'rarity', 'rarity-epic', 'level:5', 'opened', 0, now() - interval '2 days', now() - interval '2 days',
      '[{"rewardId": "wave", "rarity": "common", "duplicate": {"aether": 5}}]'),
    ('${B}', 'themed', 'themed-watercolor', 'shop', 'sealed', 150, now(), null, null),
    ('${A}', 'rarity', 'rarity-epic', 'shop', 'opened', 300, now() - interval '90 days', now() - interval '90 days', '[]'),
    ('${CLAUDE}', 'rarity', 'rarity-epic', 'shop', 'opened', 999, now(), now(), '[{"rewardId": "laugh", "rarity": "rare", "duplicate": null}]');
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
const call = async (): Promise<Json> =>
  (await as<{ j: Json }>('service_role', `select public.analytics_cosmetics(current_date - 29, null, 'UTC') as j`))[0]!.j;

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

describe('analytics_cosmetics', () => {
  it('is service_role only', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(as(role, `select public.analytics_cosmetics()`)).rejects.toThrow(/permission denied/);
      await expect(as(role, `select analytics.cosmetics(null, null, 'UTC')`)).rejects.toThrow(/permission denied/);
    }
  });

  it('counts packs in the range, without test accounts', async () => {
    const p = (await call()).packs;
    expect(p).toMatchObject({ opened: 2, openers: 2, made: 3, bought: 2, spent: 450, sealedNow: 1, cards: 3, duplicates: 2 });
    expect(p.byLook).toEqual([
      { kind: 'rarity', id: 'rarity-epic', opened: 2, bought: 1, spent: 300 },
      { kind: 'themed', id: 'themed-watercolor', opened: 0, bought: 1, spent: 150 },
    ]);
    expect(p.bySource).toEqual([{ source: 'shop', made: 2 }, { source: 'level', made: 1 }]);
    expect(p.byRarity).toEqual([{ rarity: 'common', cards: 2, duplicates: 1 }, { rarity: 'epic', cards: 1, duplicates: 1 }]);
    expect(p.series.reduce((a: number, s: Json) => a + s.opened, 0)).toBe(2);
    expect(p.series.reduce((a: number, s: Json) => a + s.bought, 0)).toBe(2);
  });

  it('lists live items with owners and equips now (titles count)', async () => {
    const d = await call();
    expect(d.items).toEqual([
      { id: 'wave', category: 'emote', rarity: 'common', owners: 2, equipped: 1 },
      { id: 'champ', category: 'title', rarity: 'epic', owners: 1, equipped: 1 },
      { id: 'laugh', category: 'emote', rarity: 'rare', owners: 0, equipped: 0 },
    ]);
    expect(d.players).toEqual({ owners: 2, equippers: 1 });
  });
});
