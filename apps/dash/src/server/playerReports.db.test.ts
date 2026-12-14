import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { MODERATION_STUB, readModerationMigration } from './moderationDb';

/**
 * REPORT A PLAYER, EXECUTED (supabase/migrations/2027-01-05-player-reports.sql; R-PLAYER-REPORT-01, owner 2026-12-14:
 * "build the report a player feature", reasons "Name, chat, cheating, other", "Signed-in players only").
 *
 * PGlite with the moderation schema under Supabase's default grants; the new file applied TWICE. Proves: a report
 * stores who, whom, why and the names (the profile's read by the server); the refusals; one open report per pair and
 * 20 a day; nothing but `player_report` is callable by a player and the table is unreadable; the dashboard's queue
 * lists it and review logs it; erasing either account removes the report; 180-day expiry.
 */
const SQL = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/2027-01-05-player-reports.sql', import.meta.url)), 'utf8');
const U = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const [A, B, C] = [U(1), U(2), U(3)];
type Json = Record<string, any>;
let db: PGlite;

async function as<T>(role: 'anon' | 'authenticated' | 'service_role', sql: string, params: unknown[] = [], uid?: string, guest = false): Promise<T[]> {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}`);
    if (uid) await db.query(`select set_config('test.uid', $1, true)`, [uid]);
    if (guest) await db.exec(`select set_config('test.guest', '1', true)`);
    const r = await db.query<T>(sql, params);
    await db.exec('commit');
    return r.rows;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
const report = async (me: string | undefined, target: string | null, reason: string, extra: { note?: string; source?: string; seen?: string; guest?: boolean } = {}): Promise<Json> =>
  (await as<{ j: Json }>('authenticated', 'select public.player_report($1, $2, $3, $4, $5) as j',
    [target, reason, extra.note ?? null, extra.source ?? null, extra.seen ?? null], me, extra.guest))[0]!.j;
const svc = async (sql: string, params: unknown[] = []): Promise<Json> => (await as<{ j: Json }>('service_role', `select ${sql} as j`, params))[0]!.j;
const rows = async (): Promise<Json[]> => (await db.query<Json>('select * from moderation.player_reports order by created_at, id')).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(MODERATION_STUB);
  await db.exec(`
    -- friends__me as production behaves: no caller or a guest is refused.
    create or replace function public.friends__me() returns uuid language plpgsql stable as $f$
    declare v uuid := nullif(current_setting('test.uid', true), '')::uuid;
    begin
      if v is null then raise exception 'not_signed_in'; end if;
      if current_setting('test.guest', true) = '1' then raise exception 'guest'; end if;
      return v;
    end $f$;
    insert into auth.users (id) select ('00000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 40) g;
    insert into public.profiles (user_id, author, discriminator) values ('${A}', 'Ada', '1111'), ('${B}', 'RudeName', '2222');
  `);
  await db.exec(readModerationMigration());
  await db.exec(SQL);
  await db.exec(SQL);
}, 60_000);
afterAll(async () => { await db.close(); });

describe('a player reports a player', () => {
  it('stores who, whom, why, the note, where, the name seen and the profile name read by the server', async () => {
    expect(await report(A, B, 'name', { note: '  slur in\tthe name ', source: 'lobby!!<script>', seen: 'OldRudeName' })).toEqual({ reported: true, already: false });
    const [r] = await rows();
    expect(r).toMatchObject({ reporter: A, reported: B, reason: 'name', note: 'slur in the name', source: 'lobbyscript',
      seen_name: 'OldRudeName', profile_name: 'RudeName#2222', status: 'open' });
  });

  it('a second report of the same player while one is open answers already and adds nothing', async () => {
    expect(await report(A, B, 'cheating')).toEqual({ reported: true, already: true });
    expect(await rows()).toHaveLength(1);
  });

  it('refuses yourself, nobody, an unknown reason, a long note, a guest and no caller', async () => {
    await expect(report(A, A, 'other')).rejects.toThrow(/self_report/);
    await expect(report(A, U(999), 'other')).rejects.toThrow(/not_found/);
    await expect(report(A, null, 'other')).rejects.toThrow(/not_found/);
    await expect(report(A, B, 'abuse')).rejects.toThrow(/bad_reason/);
    await expect(report(A, C, 'other', { note: 'x'.repeat(301) })).rejects.toThrow(/bad_note/);
    await expect(report(A, C, 'other', { guest: true })).rejects.toThrow(/guest/);
    await expect(report(undefined, C, 'other')).rejects.toThrow(/not_signed_in/);
    expect(await rows()).toHaveLength(1);
  });

  it('a player with no profile row can still be reported (a guest opponent)', async () => {
    expect(await report(A, C, 'behaviour')).toEqual({ reported: true, already: false });
    expect((await rows()).find((r) => r.reported === C)).toMatchObject({ profile_name: null, note: null, source: null });
  });

  it('allows 20 reports a day and refuses the 21st', async () => {
    for (let i = 10; i < 28; i++) await report(A, U(i), 'other'); // 18 more: 20 today
    await expect(report(A, U(30), 'other')).rejects.toThrow(/too_many/);
    expect((await rows()).filter((r) => r.reporter === A)).toHaveLength(20);
  });
});

describe('only the report call is open to players', () => {
  it('anon cannot report; a signed-in player cannot read the table, the queue or review', async () => {
    await expect(as('anon', 'select public.player_report($1, $2)', [B, 'other'], A)).rejects.toThrow(/permission denied/);
    await expect(as('authenticated', 'select * from moderation.player_reports', [], A)).rejects.toThrow(/permission denied/);
    await expect(as('authenticated', 'select public.moderation_queue()', [], A)).rejects.toThrow(/permission denied/);
    await expect(as('authenticated', 'select public.moderation_review_player_report($1, $2)', ['x@y.z', U(1)], A)).rejects.toThrow(/permission denied/);
    await expect(as('authenticated', 'select moderation.player_reports_prune()', [], A)).rejects.toThrow(/permission denied/);
  });
});

describe('the dashboard', () => {
  it('the queue lists player reports with both players, the names and how many players reported them', async () => {
    await report(C, B, 'name');
    const q = await svc('public.moderation_queue()');
    expect(q.counts.players).toBe(21);
    expect(Object.keys(q)).toEqual(expect.arrayContaining(['counts', 'reports', 'players', 'names', 'log']));
    const r = q.players.find((p: Json) => p.reporter.id === A && p.reported.id === B);
    expect(r).toMatchObject({ reason: 'name', status: 'open', note: 'slur in the name', source: 'lobbyscript', seenName: 'OldRudeName',
      profileName: 'RudeName#2222', reporter: { id: A, name: 'Ada', tag: '1111' }, reported: { id: B, name: 'RudeName', tag: '2222' },
      reportedBy: 2, reportedOpen: 2 });
  });

  it('review marks it reviewed, logs it against the reported account, and frees the pair for a new report', async () => {
    const id = (await rows()).find((r) => r.reporter === A && r.reported === B)!.id;
    const out = await svc('public.moderation_review_player_report($1, $2, $3)', ['Mod@Example.com', id, 'name reset']);
    expect(out.report).toMatchObject({ id, status: 'reviewed', reviewedBy: 'mod@example.com', modNote: 'name reset' });
    const log = (await db.query<Json>(`select * from moderation.log where action = 'review_player_report'`)).rows;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actor: 'mod@example.com', kind: 'account', target_id: B, note: 'name reset' });
    expect((await svc(`public.moderation_queue('open')`)).players.some((p: Json) => p.id === id)).toBe(false);
    expect((await svc(`public.moderation_queue('reviewed')`)).players.map((p: Json) => p.id)).toEqual([id]);
    await expect(svc('public.moderation_review_player_report($1, $2)', ['m@x.y', U(999)])).rejects.toThrow(/not_found/);
    // Tomorrow (the day limit aside) the same player can be reported again by the same reporter.
    await db.exec(`update moderation.player_reports set created_at = created_at - interval '2 days' where reporter = '${A}'`);
    expect(await report(A, B, 'cheating')).toEqual({ reported: true, already: false });
  });

  it('the earlier actions still log (the action check kept the old three)', async () => {
    await db.exec(`insert into moderation.log (actor, action) values ('m', 'review_report'), ('m', 'clear_flag'), ('m', 'reset_name')`);
    await expect(db.exec(`insert into moderation.log (actor, action) values ('m', 'made_up')`)).rejects.toThrow(/log_action_check/);
  });
});

describe('erasure and expiry', () => {
  it('erasing the reported account removes every report about it; erasing a reporter removes theirs', async () => {
    await db.query('delete from auth.users where id = $1', [B]);
    expect((await rows()).filter((r) => r.reported === B)).toHaveLength(0);
    const before = (await rows()).length;
    expect(before).toBeGreaterThan(0);
    await db.query('delete from auth.users where id = $1', [A]);
    expect((await rows()).filter((r) => r.reporter === A)).toHaveLength(0);
  });

  it('reports older than 180 days are pruned, newer ones stay', async () => {
    await report(C, U(35), 'other');
    await report(C, U(36), 'other');
    await db.exec(`update moderation.player_reports set created_at = now() - interval '181 days' where reported = '${U(35)}'`);
    expect((await db.query<{ n: number }>('select moderation.player_reports_prune() as n')).rows[0]!.n).toBe(1);
    expect((await rows()).some((r) => r.reported === U(36))).toBe(true);
    expect((await rows()).some((r) => r.reported === U(35))).toBe(false);
  });
});
