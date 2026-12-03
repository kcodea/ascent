import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RoundScoreRow } from './roundScores.lib';
import { applyV2Sql, backfillRowsOfRun, backfillV2Sql, rescoreSql, rescoreSummary, rowsThatChanged, storedMatches, type BackfillRow, type StoredScore } from './backfillV2.lib';

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('backfillRowsOfRun', () => {
  // A run recorded on rounds 1-7 (round 4 empty), two rows on round 7 (a duplicate upload).
  const boards = [
    ...[1, 2, 3, 4, 5, 6, 7].map((wave) => ({ rowId: id(wave), wave, minions: wave === 4 ? 0 : 3 })),
    { rowId: id(70), wave: 7, minions: 3 },
  ];
  const rows = backfillRowsOfRun(boards, 15, 'set2-v2', (boardWave, atRound) => ({ raw: (boardWave * 100 + atRound) / 10000, refWave: atRound }));
  const by = new Map(rows.map((r) => [r.rowId, r]));

  it('scores every board with minions at its own round, and leaves an empty board unscored', () => {
    expect(by.get(id(3))).toMatchObject({ raw: 0.0303, refWave: 3, carried: null });
    expect(by.get(id(4))).toMatchObject({ raw: null, refWave: null, carried: null });
  });
  it('puts the carried scores of rounds 8-15 on every row of the final round, and nowhere else', () => {
    const want = { ref: 'set2-v2', rounds: Object.fromEntries([8, 9, 10, 11, 12, 13, 14, 15].map((r) => [String(r), (700 + r) / 10000])) };
    expect(by.get(id(7))!.carried).toEqual(want);
    expect(by.get(id(70))!.carried).toEqual(want);
    expect(rows.filter((r) => r.carried !== null).map((r) => r.rowId).sort()).toEqual([id(7), id(70)].sort());
  });
  it('an empty final board carries zeros without a fight', () => {
    let fights = 0;
    const r = backfillRowsOfRun([{ rowId: id(1), wave: 7, minions: 0 }], 9, 'set2-v2', () => { fights++; return { raw: 0.5, refWave: 1 }; });
    expect(fights).toBe(0);
    expect(r[0]!.carried).toEqual({ ref: 'set2-v2', rounds: { '8': 0, '9': 0 } });
  });
  it('a run that reached the last reference round carries an empty map (it is complete)', () => {
    const r = backfillRowsOfRun([{ rowId: id(1), wave: 16, minions: 2 }], 15, 'set2-v2', () => ({ raw: 0.5, refWave: 15 }));
    expect(r[0]!.carried).toEqual({ ref: 'set2-v2', rounds: {} });
  });
});

describe('backfillV2Sql', () => {
  const rows: BackfillRow[] = [
    { rowId: id(1), raw: 0.25, refWave: 6, carried: null },
    { rowId: id(2), raw: null, refWave: null, carried: { ref: 'set2-v2', rounds: { '8': 0 } } },
  ];
  const sql = backfillV2Sql('set2-v2', rows);

  it('is one transaction that only updates public.boards', () => {
    expect(sql.match(/^begin;$/gm)).toHaveLength(1);
    expect(sql.match(/^commit;$/gm)).toHaveLength(1);
    const statements = sql.split('\n').filter((l) => /^(update|insert|delete|select|alter|drop|create|truncate)\b/i.test(l));
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/^update public\.boards b set /);
  });
  it('writes the score, the version, the reference round and the carried map', () => {
    expect(sql).toContain(`('${id(1)}'::uuid, 0.25, 6, null)`);
    expect(sql).toContain(`('${id(2)}'::uuid, null, null, '{"ref":"set2-v2","rounds":{"8":0}}')`);
    expect(sql).toContain("strength_ref = case when v.raw is null then null else 'set2-v2' end");
  });
  it('refuses a row id that is not a uuid, and an unexpected version string', () => {
    expect(() => backfillV2Sql('set2-v2', [{ rowId: "x'; drop table boards; --", raw: 0.1, refWave: 1, carried: null }])).toThrow(/uuid/);
    expect(() => backfillV2Sql("v'2", rows)).toThrow(/version/);
  });
});

describe('applyV2Sql: the one file an owner applies', () => {
  const migration = readFileSync(join(__dirname, '../../../../supabase/migrations/2026-11-23-strength-v2.sql'), 'utf8');
  const rows: BackfillRow[] = [{ rowId: id(1), raw: 0.25, refWave: 6, carried: { ref: 'set2-v2', rounds: { '7': 0.1 } } }];
  const sql = applyV2Sql(migration, 'set2-v2', rows);

  it('is the real migration with the backfill inside its one transaction, before the pool is re-rated', () => {
    expect(sql.match(/^begin;$/gm)).toHaveLength(1);
    expect(sql.match(/^commit;$/gm)).toHaveLength(1);
    const begin = sql.search(/^begin;$/m);
    const update = sql.indexOf('update public.boards b set strength_raw');
    const rerate = sql.lastIndexOf('select public.pool_strength_refresh(null, null, null);'); // the statement, not the header's mention
    const commit = sql.search(/^commit;$/m);
    expect(begin).toBeGreaterThan(0);
    expect(update).toBeGreaterThan(sql.indexOf('add column if not exists strength_carried')); // the column exists first
    expect(update).toBeGreaterThan(begin);
    expect(rerate).toBeGreaterThan(update);
    expect(commit).toBeGreaterThan(rerate);
    // Nothing of the migration is lost: take the inserted block out and the file is the migration again.
    const from = sql.indexOf('-- ── 7b. BACKFILL');
    const to = sql.indexOf('where b.id = v.id;', from) + 'where b.id = v.id;'.length + 2;
    expect(sql.slice(0, from) + sql.slice(to)).toBe(migration);
  });

  it('refuses a migration it cannot place the backfill in', () => {
    expect(() => applyV2Sql('begin;\nselect 1;\ncommit;\n', 'set2-v2', rows)).toThrow(/8\. Start/);
  });
});

/**
 * THE RE-SCORE AFTER A RELEASE (R-STRENGTH-RESCORE-01, owner 2026-12-01: "build the re-score into ship ascent"). A
 * board's stored score is never recomputed, so `rescore` fights every live board with the current rules and writes
 * only the rows the database does not already hold.
 */
describe('rescore: only the rows whose stored score no longer matches', () => {
  const V = 'set2-v2';
  const carried = { ref: V, rounds: { '14': 0.05, '15': 0.0125 } };
  const fresh: BackfillRow[] = [
    { rowId: id(1), raw: 0.4375, refWave: 9, carried: null },
    { rowId: id(2), raw: 0.2313, refWave: 10, carried: null },
    { rowId: id(3), raw: null, refWave: null, carried: null }, // an empty board
    { rowId: id(4), raw: 0.6, refWave: 13, carried },
  ];
  const stored = (over: Record<number, Partial<StoredScore> | undefined> = {}): Map<string, StoredScore> => {
    const base: Record<number, StoredScore> = {
      1: { raw: 0.4375, ref: V, wave: 9, carried: null },
      2: { raw: 0.2313, ref: V, wave: 10, carried: null },
      3: { raw: null, ref: null, wave: null, carried: null },
      4: { raw: 0.6, ref: V, wave: 13, carried: { ref: V, rounds: { '14': 0.05, '15': 0.0125 } } },
    };
    const m = new Map<string, StoredScore>();
    for (const n of [1, 2, 3, 4]) if (!(n in over) || over[n] !== undefined) m.set(id(n), { ...base[n]!, ...(over[n] ?? {}) });
    return m;
  };

  it('nothing changed: a database that already holds every fresh score yields no rows', () => {
    expect(rowsThatChanged(fresh, stored(), V)).toEqual([]);
  });
  it('a score that moved is a changed row (the Gorun case: the same board, a balance change, a new win rate)', () => {
    expect(rowsThatChanged(fresh, stored({ 2: { raw: 0.3344 } }), V).map((r) => r.rowId)).toEqual([id(2)]);
  });
  it('scores are compared at the 4 decimals they are stored with', () => {
    expect(storedMatches(fresh[0]!, { raw: 0.43750000001, ref: V, wave: 9, carried: null }, V)).toBe(true);
    expect(storedMatches(fresh[0]!, { raw: 0.4376, ref: V, wave: 9, carried: null }, V)).toBe(false);
  });
  it('the same number under another reference version, or at another reference round, is not the same score', () => {
    expect(storedMatches(fresh[0]!, { raw: 0.4375, ref: 'set2-v1', wave: 9, carried: null }, V)).toBe(false);
    expect(storedMatches(fresh[0]!, { raw: 0.4375, ref: V, wave: 8, carried: null }, V)).toBe(false);
  });
  it('a row the database has no score for, or does not know at all, is changed', () => {
    expect(rowsThatChanged(fresh, stored({ 1: { raw: null, ref: null, wave: null } }), V).map((r) => r.rowId)).toEqual([id(1)]);
    expect(rowsThatChanged(fresh, stored({ 2: undefined }), V).map((r) => r.rowId)).toEqual([id(2)]);
  });
  it('an empty board matches only an unscored row', () => {
    expect(storedMatches(fresh[2]!, { raw: null, ref: null, wave: null, carried: null }, V)).toBe(true);
    expect(storedMatches(fresh[2]!, { raw: 0, ref: V, wave: 4, carried: null }, V)).toBe(false);
  });
  it('a carried score that moved, went missing or was left on a row that is no longer final is a change', () => {
    expect(rowsThatChanged(fresh, stored({ 4: { carried: { ref: V, rounds: { '14': 0.05, '15': 0.2 } } } }), V).map((r) => r.rowId)).toEqual([id(4)]);
    expect(rowsThatChanged(fresh, stored({ 4: { carried: { ref: V, rounds: { '14': 0.05 } } } }), V).map((r) => r.rowId)).toEqual([id(4)]);
    expect(rowsThatChanged(fresh, stored({ 4: { carried: null } }), V).map((r) => r.rowId)).toEqual([id(4)]);
    expect(rowsThatChanged(fresh, stored({ 1: { carried: { ref: V, rounds: { '10': 0.1 } } } }), V).map((r) => r.rowId)).toEqual([id(1)]);
  });

  it('the summary tells moved scores from newly scored rows and carried-only changes', () => {
    const db = stored({ 1: { raw: null, ref: null, wave: null }, 2: { raw: 0.3344 }, 4: { carried: null } });
    const changed = rowsThatChanged(fresh, db, V);
    const s = rescoreSummary(changed, db, V);
    expect(s).toMatchObject({ moved: 1, newlyScored: 1, carriedOnly: 1 });
    expect(s.largest).toBeCloseTo(0.1031, 4);
  });

  const R = 'set2-rounds-v1';
  const noRounds = { version: R, rows: [] as RoundScoreRow[] };
  const statementsOf = (sql: string): string[] => sql.split('\n').filter((l) => /^(update|insert|delete|select|alter|drop|create|truncate|begin|commit)\b/i.test(l));

  it('the file is one transaction: the lock, the changed rows, then the full pool refresh; it lists only the changed rows', () => {
    const changed = rowsThatChanged(fresh, stored({ 2: { raw: 0.3344 } }), V);
    const sql = rescoreSql({ version: V, rows: changed }, noRounds, 'v0.2.23');
    expect(sql).toContain('POOL RE-SCORE (v0.2.23)');
    expect(statementsOf(sql)).toEqual([
      'begin;',
      "select pg_advisory_xact_lock(hashtext('public.pool_refresh_dirty'));",
      `update public.boards b set strength_raw = v.raw::numeric, strength_ref = case when v.raw is null then null else '${V}' end,`,
      'select public.pool_strength_refresh(null, null, null);',
      'select public.pool_strength_hist_refresh();',
      'commit;',
    ]);
    expect(sql).toContain(`('${id(2)}'::uuid, 0.2313, 10, null)`);
    expect(sql).not.toContain(id(1));
    expect(sql.replace(/--[^\n]*/g, '')).not.toMatch(/\b(delete|drop|truncate|insert)\b/i);
  });
  it('never leaves the rating to pool_refresh_dirty: an UPDATE of boards queues nothing for it (2026-12-02)', () => {
    const sql = rescoreSql({ version: V, rows: fresh }, noRounds, '');
    expect(sql.replace(/--[^\n]*/g, '')).not.toContain('pool_refresh_dirty()');
  });
  it('carries the changed ROUND scores too (R-LOBBY-23: the medal limits read them), in the same transaction before the refresh', () => {
    const round = { version: R, rows: [{ rowId: id(1), wins: 37 }, { rowId: id(3), wins: null }] };
    const sql = rescoreSql({ version: V, rows: [] }, round, 'v0.2.23');
    expect(statementsOf(sql)).toEqual([
      'begin;',
      "select pg_advisory_xact_lock(hashtext('public.pool_refresh_dirty'));",
      `update public.boards b set round_wins = v.wins::smallint, round_ref = case when v.wins is null then null else '${R}' end`,
      'select public.pool_strength_refresh(null, null, null);',
      'select public.pool_strength_hist_refresh();',
      'commit;',
    ]);
    expect(sql).toContain(`('${id(1)}'::uuid, 37)`);
    expect(sql).toContain(`('${id(3)}'::uuid, null::int)`);
    const both = statementsOf(rescoreSql({ version: V, rows: fresh }, round, ''));
    expect(both.filter((l) => l.startsWith('update public.boards'))).toHaveLength(2);
  });
  it('writes nothing when nothing changed, and refuses a label that could break out of the comment', () => {
    expect(() => rescoreSql({ version: V, rows: [] }, noRounds, 'v0.2.23')).toThrow(/nothing changed/);
    expect(() => rescoreSql({ version: V, rows: fresh }, noRounds, 'v1\nselect 1')).toThrow(/label/);
  });
});

