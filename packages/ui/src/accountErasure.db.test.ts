import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * ACCOUNT ERASURE, THE OUTSIDE PARTS, EXECUTED (R-ACCOUNT-DELETE-02, owner 2026-12-14: "Erase them").
 * PGlite with a stub `auth`, a stub `storage.objects` and the Worker's key table. Both migrations run twice
 * (idempotent). Proves:
 *  - a purge clears the replay from the player's kept game rows (inline, pointer, head, the "has a replay" fact) and
 *    keeps the row, its result and its final board; another player's rows are untouched; snapshots stay;
 *  - a purge queues the account's id, and nothing else is queued;
 *  - the Worker's calls need the writer key; `due` lists the folder's files; `done` keeps the row while Storage
 *    still holds files or the Worker reported an error, and drops it once both are clear;
 *  - Storage's policies: only a queued folder is readable and deletable by a keyless caller.
 */
const mig = (f: string): string => readFileSync(join(__dirname, '../../../supabase/migrations', f), 'utf8');
const DELETION = mig('2027-01-02-account-deletion.sql');
const ERASURE = mig('2027-01-03-account-erasure.sql');
const SECRET = 'test-writer-secret-not-real';
const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, is_anonymous boolean not null default false);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public to anon, authenticated;

  create schema storage;
  create table storage.objects (id bigserial primary key, bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, delete on storage.objects to anon, authenticated;
  grant execute on function storage.foldername(text) to anon, authenticated;

  create table public.versus_cf_writer_keys (key_hash text primary key, note text);
  create table public.profiles (user_id uuid primary key references auth.users on delete cascade, author text);
  create table public.boards (id bigserial primary key, user_id uuid references auth.users on delete set null, author text);
  create table public.run_telemetry (id bigserial primary key, user_id uuid references auth.users on delete set null, author text,
    replay jsonb, replay_path text, replay_head jsonb, tp_v2_version text, tp_final_board jsonb, tp_record jsonb, placement int);
  create table public.practice_games (id bigserial primary key, user_id uuid references auth.users on delete set null, author text,
    replay jsonb, tp_v2_version text);
`;
const U = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
let db: PGlite;

async function one<T>(sql: string, params: unknown[] = []): Promise<T> { return (await db.query<T>(sql, params)).rows[0]!; }
async function all<T>(sql: string, params: unknown[] = []): Promise<T[]> { return (await db.query<T>(sql, params)).rows; }
async function asAnon<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec('set role anon');
  try { return (await db.query<T>(sql, params)).rows; } finally { await db.exec('reset role'); }
}
async function seed(n: number, name: string): Promise<void> {
  await db.query(`insert into auth.users (id) values ($1)`, [U(n)]);
  await db.query(`insert into public.profiles (user_id, author) values ($1, $2)`, [U(n), name]);
  await db.query(`insert into public.boards (user_id, author) values ($1, $2)`, [U(n), name]);
  await db.query(
    `insert into public.run_telemetry (user_id, author, replay, replay_path, replay_head, tp_v2_version, tp_final_board, tp_record, placement) values
       ($1, $2, null, $3, '{"seed":"1","name":"x"}', '2', '[{"id":"c1"}]', '{"w":3}', 2),
       ($1, $2, '{"seed":"2","v2":{"version":"2"}}', null, null, '2', '[{"id":"c2"}]', '{"w":5}', 1)`,
    [U(n), name, `${U(n)}/a.json.gz`]);
  await db.query(`insert into public.practice_games (user_id, author, replay, tp_v2_version) values ($1, $2, '{"seed":"3"}', '2')`, [U(n), name]);
  await db.query(`insert into storage.objects (bucket_id, name) values ('replays', $1), ('replays', $2)`, [`${U(n)}/a.json.gz`, `${U(n)}/b.json.gz`]);
}
async function purge(n: number): Promise<void> {
  await db.query(`select set_config('test.uid', $1, false)`, [U(n)]);
  await db.query('select public.request_account_deletion()');
  await db.query(`update public.account_deletions set purge_after = now() - interval '1 minute' where user_id = $1`, [U(n)]);
  await db.query('select maint.account_purge_run()');
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(DELETION); await db.exec(ERASURE);
  await db.exec(DELETION); await db.exec(ERASURE);
  await db.query(`insert into public.versus_cf_writer_keys (key_hash, note) values ($1, 'ascent-hub')`, [createHash('sha256').update(SECRET).digest('hex')]);
  await db.query(`insert into storage.objects (bucket_id, name) values ('other', $1)`, [`${U(1)}/keep.bin`]);
  await seed(1, 'Ada');
  await seed(2, 'Bo');
  await purge(1);
});
afterAll(async () => { await db.close(); });

describe('the purge clears the replays and queues the id', () => {
  it('kept game rows lose the replay, keep the result and final board, and carry no id', async () => {
    const rows = await all<Record<string, unknown>>(`select * from public.run_telemetry where author like 'Deleted player #%' order by id`);
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.user_id).toBeNull();
      expect(r.replay).toBeNull();
      expect(r.replay_path).toBeNull();
      expect(r.replay_head).toBeNull();
      expect(r.tp_v2_version).toBeNull();
      expect(r.tp_final_board).not.toBeNull();
      expect(r.tp_record).not.toBeNull();
      expect(r.placement).not.toBeNull();
    }
    const p = await one<{ replay: unknown; tp_v2_version: unknown }>(`select replay, tp_v2_version from public.practice_games where author like 'Deleted player #%'`);
    expect(p).toEqual({ replay: null, tp_v2_version: null });
  });

  it('nowhere in the kept rows does the old id survive', async () => {
    const n = await one<{ n: number }>(`select count(*)::int as n from public.run_telemetry where row_to_json(run_telemetry)::text like $1`, [`%${U(1)}%`]);
    expect(n.n).toBe(0);
  });

  it('another player keeps every replay; the snapshot stays under the alias', async () => {
    const bo = await all<{ replay: unknown; replay_path: unknown; tp_v2_version: unknown }>(`select replay, replay_path, tp_v2_version from public.run_telemetry where user_id = $1 order by id`, [U(2)]);
    expect(bo.map((r) => r.tp_v2_version)).toEqual(['2', '2']);
    expect(bo[0]!.replay_path).toBe(`${U(2)}/a.json.gz`);
    expect(bo[1]!.replay).not.toBeNull();
    expect((await one<{ n: number }>(`select count(*)::int as n from public.boards where author like 'Deleted player #%'`)).n).toBe(1);
  });

  it('exactly the purged account is queued', async () => {
    expect(await all(`select user_id, tries from maint.account_erasure_queue`)).toEqual([{ user_id: U(1), tries: 0 }]);
  });
});

describe('the Worker drains the queue', () => {
  it('no key, no answer', async () => {
    await expect(asAnon(`select public.account_erase_cf_due('wrong', 5)`)).rejects.toThrow(/forbidden/);
    await expect(asAnon(`select public.account_erase_cf_done(null, $1::uuid, null)`, [U(1)])).rejects.toThrow(/forbidden/);
  });

  it('due lists the account with the files under its folder in the replays bucket only', async () => {
    const [r] = await asAnon<{ j: Array<{ userId: string; files: string[] }> }>(`select public.account_erase_cf_due($1, 5) as j`, [SECRET]);
    expect(r!.j).toEqual([{ userId: U(1), files: [`${U(1)}/a.json.gz`, `${U(1)}/b.json.gz`] }]);
  });

  it('Storage lets a keyless caller read and delete only the queued folder', async () => {
    const seen = await asAnon<{ name: string }>(`select name from storage.objects order by name`);
    expect(seen.map((s) => s.name)).toEqual([`${U(1)}/a.json.gz`, `${U(1)}/b.json.gz`]);
    await asAnon(`delete from storage.objects where name = $1`, [`${U(1)}/a.json.gz`]);
    await asAnon(`delete from storage.objects`);
    const left = await all<{ name: string }>(`select name from storage.objects order by name`);
    expect(left.map((s) => s.name)).toEqual([`${U(1)}/keep.bin`, `${U(2)}/a.json.gz`, `${U(2)}/b.json.gz`]);
  });

  it('done keeps the row on an error or while files remain, and drops it when both are clear', async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('replays', $1)`, [`${U(1)}/late.json.gz`]);
    const [a] = await asAnon<{ j: unknown }>(`select public.account_erase_cf_done($1, $2::uuid, null) as j`, [SECRET, U(1)]);
    expect(a!.j).toEqual({ done: false, left: 1 });
    await db.query(`delete from storage.objects where name = $1`, [`${U(1)}/late.json.gz`]);
    const [b] = await asAnon<{ j: unknown }>(`select public.account_erase_cf_done($1, $2::uuid, 'hub 503') as j`, [SECRET, U(1)]);
    expect(b!.j).toEqual({ done: false, left: 0 });
    expect(await one(`select tries, last_error from maint.account_erasure_queue`)).toEqual({ tries: 2, last_error: 'hub 503' });
    expect(await one(`select waiting::int, most_tries, last_error from maint.account_erasure_report()`)).toEqual({ waiting: 1, most_tries: 2, last_error: 'hub 503' });
    const [c] = await asAnon<{ j: unknown }>(`select public.account_erase_cf_done($1, $2::uuid, null) as j`, [SECRET, U(1)]);
    expect(c!.j).toEqual({ done: true, left: 0 });
    expect(await all(`select 1 from maint.account_erasure_queue`)).toEqual([]);
    expect(await asAnon(`select name from storage.objects`)).toEqual([]);
  });

  it('the client roles cannot touch the queue', async () => {
    await expect(asAnon(`select * from maint.account_erasure_queue`)).rejects.toThrow();
  });
});
