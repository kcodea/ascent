import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { MODERATION_STUB, readModerationMigration } from './moderationDb';

/**
 * MUTE AND SUSPEND, EXECUTED (supabase/migrations/2027-01-07-moderation-sanctions.sql; R-MOD-SANCTION-01, owner
 * 2026-12-15: "build the ban and mute tools", "Cannot sign in at all", "1 day, 7 days, 30 days, permanent", "That it
 * happened, until when, and how to appeal").
 *
 * PGlite with the moderation schema under Supabase's default grants; the player-reports file and the new file each
 * applied, the new one TWICE. Proves: a suspension writes Supabase Auth's own ban and a mute writes the token claim,
 * both derived from the one table; the four lengths and nothing else; a new sanction replaces the one in force; a
 * lift and an expiry clear the auth fields; every action is logged; a muted sender's direct message is refused; the
 * dashboard's player cards carry what is in force; the suspension date is answered only to the holder of that
 * account's refresh token; players can call nothing but that notice.
 */
const mig = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../../supabase/migrations/${f}`, import.meta.url)), 'utf8');
const SQL = mig('2027-01-07-moderation-sanctions.sql');
const U = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const [A, B, C] = [U(1), U(2), U(3)];
type Json = Record<string, any>;
let db: PGlite;

async function as<T>(role: 'anon' | 'authenticated' | 'service_role', sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}`);
    const r = await db.query<T>(sql, params);
    await db.exec('commit');
    return r.rows;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
const svc = async (sql: string, params: unknown[] = []): Promise<Json> => (await as<{ j: Json }>('service_role', `select ${sql} as j`, params))[0]!.j;
const sanction = (user: string, kind: string, days: number | null, note: string | null = null): Promise<Json> =>
  svc('public.moderation_sanction($1, $2, $3, $4, $5)', ['Mod@Example.com', user, kind, days, note]);
const lift = (user: string, kind: string): Promise<Json> => svc('public.moderation_lift($1, $2, $3, $4)', ['mod@example.com', user, kind, null]);
const authRow = async (user: string): Promise<{ banned_until: Date | null; raw_app_meta_data: Json | null }> =>
  (await db.query<{ banned_until: Date | null; raw_app_meta_data: Json | null }>('select banned_until, raw_app_meta_data from auth.users where id = $1', [user])).rows[0]!;
const daysFromNow = (d: Date | string): number => (new Date(d).getTime() - Date.now()) / 86_400_000;
const sendDm = (from: string, to: string): Promise<unknown> => db.query('insert into public.direct_messages (sender, recipient, body) values ($1, $2, $3)', [from, to, 'hi']);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(MODERATION_STUB);
  await db.exec(`
    alter table auth.users add column banned_until timestamptz, add column raw_app_meta_data jsonb;
    create table auth.refresh_tokens (id bigserial primary key, token varchar(255), user_id varchar(255), revoked boolean);
    insert into auth.users (id, raw_app_meta_data) values ('${A}', '{"provider":"email"}'), ('${B}', null), ('${C}', '{}');
    insert into public.profiles (user_id, author, discriminator) values ('${A}', 'Ada', '1111'), ('${B}', 'Bo', '2222');
    insert into auth.refresh_tokens (token, user_id) values ('token-of-ada-000', '${A}'), ('token-of-bo-0000', '${B}');
  `);
  await db.exec(readModerationMigration());
  await db.exec(mig('2027-01-05-player-reports.sql'));
  await db.exec(SQL);
  await db.exec(SQL);
}, 60_000);
afterAll(async () => { await db.close(); });

describe('a suspension', () => {
  it('writes Supabase Auth\'s own ban for the length picked, keeps other metadata, and is logged', async () => {
    const r = await sanction(A, 'suspend', 7, '  repeated abuse  ');
    expect(r.ok).toBe(true);
    expect(r.who.suspended.permanent).toBe(false);
    const row = await authRow(A);
    expect(daysFromNow(row.banned_until!)).toBeGreaterThan(6.99);
    expect(daysFromNow(row.banned_until!)).toBeLessThan(7.01);
    expect(row.raw_app_meta_data).toEqual({ provider: 'email' });
    const log = (await db.query<Json>(`select * from moderation.log where action = 'suspend'`)).rows;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actor: 'mod@example.com', kind: 'account', target_id: A, note: 'repeated abuse' });
  });

  it('a new one replaces the one in force; permanent is carried as a far date', async () => {
    await sanction(A, 'suspend', null);
    const row = await authRow(A);
    expect(new Date(row.banned_until!).getUTCFullYear()).toBe(2999);
    expect((await svc('moderation.who($1)', [A]).catch(() => null))).toBeNull(); // players' and the service role's direct call: refused
    const active = (await db.query<Json>(`select * from moderation.sanctions where user_id = $1 and kind = 'suspend' and lifted_at is null`, [A])).rows;
    expect(active).toHaveLength(1);
    expect(active[0]!.until).toBeNull();
  });

  it('a lift clears the ban and is logged; a second lift has nothing to lift', async () => {
    const r = await lift(A, 'suspend');
    expect(r.who.suspended).toBeNull();
    expect((await authRow(A)).banned_until).toBeNull();
    expect((await db.query<Json>(`select 1 from moderation.log where action = 'unsuspend'`)).rows).toHaveLength(1);
    await expect(lift(A, 'suspend')).rejects.toThrow(/not_found/);
  });
});

describe('a mute', () => {
  it('rides in the token metadata, and a muted sender\'s direct message is refused at once', async () => {
    await sendDm(B, A);
    const r = await sanction(B, 'mute', 1);
    expect(r.who.muted.permanent).toBe(false);
    const meta = (await authRow(B)).raw_app_meta_data!;
    expect(daysFromNow(meta.muted_until)).toBeGreaterThan(0.99);
    expect(daysFromNow(meta.muted_until)).toBeLessThan(1.01);
    expect((await authRow(B)).banned_until).toBeNull();
    await expect(sendDm(B, A)).rejects.toThrow(/muted/);
    await sendDm(A, B); // the other way still goes
  });

  it('an expired mute is no longer in force, and the next sync clears the claim', async () => {
    await db.query(`update moderation.sanctions set until = now() - interval '1 minute' where user_id = $1 and kind = 'mute'`, [B]);
    await sendDm(B, A);
    await db.query('select moderation.sanction_sync($1)', [B]);
    expect((await authRow(B)).raw_app_meta_data).toEqual({});
  });

  it('a mute and a suspension are independent', async () => {
    await sanction(C, 'mute', 30);
    await sanction(C, 'suspend', 1);
    await lift(C, 'suspend');
    const row = await authRow(C);
    expect(row.banned_until).toBeNull();
    expect(daysFromNow(row.raw_app_meta_data!.muted_until)).toBeGreaterThan(29.9);
    await lift(C, 'mute');
    expect((await authRow(C)).raw_app_meta_data).toEqual({});
  });
});

describe('the refusals', () => {
  it('only the two kinds, only the four lengths, only an account that exists', async () => {
    await expect(sanction(A, 'ban', 7)).rejects.toThrow(/bad_kind/);
    await expect(sanction(A, 'mute', 3)).rejects.toThrow(/bad_length/);
    await expect(sanction(A, 'mute', 0)).rejects.toThrow(/bad_length/);
    await expect(sanction(U(99), 'mute', 7)).rejects.toThrow(/not_found/);
    await expect(svc('public.moderation_sanction($1, $2, $3, $4, $5)', ['', A, 'mute', 7, null])).rejects.toThrow(/bad_actor/);
  });

  it('a player can call neither action and cannot read the table', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(as(role, 'select public.moderation_sanction($1, $2, $3, $4, $5)', ['x', A, 'mute', 7, null])).rejects.toThrow(/permission denied/);
      await expect(as(role, 'select public.moderation_lift($1, $2, $3, $4)', ['x', A, 'mute', null])).rejects.toThrow(/permission denied/);
      await expect(as(role, 'select * from moderation.sanctions')).rejects.toThrow(/permission denied/);
    }
  });
});

describe('what the player is told', () => {
  it('the suspension date goes to the holder of that account\'s refresh token, and to nobody else', async () => {
    await sanction(A, 'suspend', 30, 'private note');
    const notice = async (token: string | null): Promise<Json> => (await as<{ j: Json }>('anon', 'select public.suspension_notice($1) as j', [token]))[0]!.j;
    const mine = await notice('token-of-ada-000');
    expect(mine.suspended).toBe(true);
    expect(mine.permanent).toBe(false);
    expect(daysFromNow(mine.until)).toBeGreaterThan(29.9);
    expect(JSON.stringify(mine)).not.toContain('private note');
    expect(await notice('token-of-bo-0000')).toEqual({ suspended: false });
    expect(await notice('no-such-token-00')).toEqual({ suspended: false });
    expect(await notice(null)).toEqual({ suspended: false });
    expect(await notice('x')).toEqual({ suspended: false });
    await sanction(A, 'suspend', null);
    expect(await notice('token-of-ada-000')).toEqual({ suspended: true, permanent: true, until: null });
    await lift(A, 'suspend');
  });
});

describe('the dashboard', () => {
  it('player cards and search results carry what is in force', async () => {
    await sanction(B, 'mute', 7);
    const q = await svc('public.moderation_queue($1, $2, $3)', ['open', 'open', 50]);
    expect(q.log.some((l: Json) => l.action === 'mute')).toBe(true);
    const who = (await db.query<{ j: Json }>('select moderation.who($1) as j', [B])).rows[0]!.j;
    expect(who).toMatchObject({ id: B, name: 'Bo', tag: '2222', suspended: null });
    expect(who.muted.permanent).toBe(false);
    // The dashboard's search lists it on each account too, and still refuses a player.
    const hit = (await svc('public.moderation_search($1)', ['Bo'])).accounts.find((x: Json) => x.id === B);
    expect(hit).toMatchObject({ name: 'Bo', tag: '2222', suspended: null });
    expect(hit.muted.permanent).toBe(false);
    await expect(as('authenticated', 'select public.moderation_search($1)', ['Bo'])).rejects.toThrow(/permission denied/);
    await lift(B, 'mute');
    expect((await svc('public.moderation_search($1)', ['Bo'])).accounts.find((x: Json) => x.id === B).muted).toBeNull();
  });

  it('erasing the account removes its sanctions', async () => {
    await sanction(C, 'mute', 7);
    await db.query('delete from auth.users where id = $1', [C]);
    expect((await db.query('select 1 from moderation.sanctions where user_id = $1', [C])).rows).toHaveLength(0);
  });
});
