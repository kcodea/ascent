import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRENGTH_BANDS } from '@game/sim';
import {
  ROUND_MIGRATION_START_MARKER, applyRoundScoresSql, medalRoundRow, roundRowsThatChanged, roundScoreRowsOfRun, roundScoresTopUpSql, roundScoresUpdateSql,
  runScoresOfRows, storedRoundMatches, type RoundScoreRow, type StoredRoundScore,
} from './roundScores.lib';

/**
 * The round score backfill (R-LOBBY-23): what `npm run strength -- roundscores` writes for an owner to apply.
 */
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const shape = (last: number, opts: { empty?: number[]; twice?: number[] } = {}): { rowId: string; wave: number; minions: number }[] => {
  const out: { rowId: string; wave: number; minions: number }[] = [];
  for (let w = 1; w <= last; w++) {
    out.push({ rowId: id(w), wave: w, minions: opts.empty?.includes(w) ? 0 : 4 });
    if (opts.twice?.includes(w)) out.push({ rowId: id(100 + w), wave: w, minions: 4 });
  }
  return out;
};

describe('roundScoreRowsOfRun', () => {
  it('scores every board with minions on rounds 1 to 15 at its own round; an empty board and a later round get none', () => {
    const asked: number[] = [];
    const rows = roundScoreRowsOfRun(shape(17, { empty: [4] }), 15, (round) => { asked.push(round); return round * 5; });
    expect(asked.sort((a, b) => a - b)).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(rows.find((r) => r.rowId === id(4))!.wins).toBeNull();
    expect(rows.find((r) => r.rowId === id(9))!.wins).toBe(45);
    expect(rows.filter((r) => r.rowId === id(16) || r.rowId === id(17)).map((r) => r.wins)).toEqual([null, null]);
  });

  it('every row of a round gets that round\'s one score (the first board is the one fought)', () => {
    let fights = 0;
    const rows = roundScoreRowsOfRun(shape(9, { twice: [8] }), 15, (round) => { fights++; return round; });
    expect(fights).toBe(9);
    expect(rows.filter((r) => r.rowId === id(8) || r.rowId === id(108)).map((r) => r.wins)).toEqual([8, 8]);
  });

  it('the two scores the database will derive from the rows', () => {
    const boards = shape(12);
    const rows = roundScoreRowsOfRun(boards, 15, (round) => (round === 7 ? 50 : round === 8 ? 90 : round === 9 ? 100 : 34));
    expect(runScoresOfRows(boards, rows)).toEqual({ mid: 80, final: 34 });
    const short = shape(8);
    expect(runScoresOfRows(short, roundScoreRowsOfRun(short, 15, () => 20))).toEqual({ mid: null, final: 20 });
    // A board that could not be scored leaves the game without scores.
    expect(runScoresOfRows(boards, roundScoreRowsOfRun(boards, 15, (round) => (round === 12 ? null : 34)))).toEqual({ mid: null, final: null });
  });
});

describe('the SQL', () => {
  const rows: RoundScoreRow[] = [{ rowId: id(1), wins: 74 }, { rowId: id(2), wins: null }, { rowId: id(3), wins: 0 }];

  it('the update names only the two round score columns, by board id', () => {
    const sql = roundScoresUpdateSql('set2-rounds-v1', rows);
    expect(sql).toContain("update public.boards b set round_wins = v.wins::smallint, round_ref = case when v.wins is null then null else 'set2-rounds-v1' end");
    expect(sql).toContain(`('${id(1)}'::uuid, 74)`);
    expect(sql).toContain(`('${id(2)}'::uuid, null::int)`);
    expect(sql).toContain(`('${id(3)}'::uuid, 0)`);
    expect(sql.trimEnd().endsWith('where b.id = v.id;')).toBe(true);
    expect(sql).not.toMatch(/strength_raw|delete|drop /i);
  });

  it('refuses a row id that is not a uuid, a score that is not a whole 0..100, and an unexpected version', () => {
    expect(() => roundScoresUpdateSql('set2-rounds-v1', [{ rowId: "x'; drop table boards; --", wins: 1 }])).toThrow(/uuid/);
    expect(() => roundScoresUpdateSql('set2-rounds-v1', [{ rowId: id(1), wins: 101 }])).toThrow(/round score/);
    expect(() => roundScoresUpdateSql('set2-rounds-v1', [{ rowId: id(1), wins: 0.5 }])).toThrow(/round score/);
    expect(() => roundScoresUpdateSql("v'1", rows)).toThrow(/version/);
  });

  it('the top-up is one transaction: the scores, then the games are rated again', () => {
    const sql = roundScoresTopUpSql('set2-rounds-v1', rows);
    expect(sql.match(/^begin;$/gm)).toHaveLength(1);
    expect(sql.match(/^commit;$/gm)).toHaveLength(1);
    expect(sql.indexOf('update public.boards b set round_wins')).toBeGreaterThan(sql.search(/^begin;$/m));
    expect(sql.indexOf('select public.pool_strength_refresh(null, null, null);')).toBeGreaterThan(sql.indexOf('where b.id = v.id;'));
    expect(sql.search(/^commit;$/m)).toBeGreaterThan(sql.indexOf('select public.pool_strength_refresh(null, null, null);'));
  });
});

describe('applyRoundScoresSql: the one file an owner applies', () => {
  const migration = readFileSync(join(__dirname, '../../../../supabase/migrations/2026-12-11-round-score-bands.sql'), 'utf8');
  const rows: RoundScoreRow[] = [{ rowId: id(1), wins: 74 }];
  const sql = applyRoundScoresSql(migration, 'set2-rounds-v1', rows);

  it('is the real migration with the backfill inside its one transaction, after the columns exist and before the games are rated', () => {
    expect(sql.match(/^begin;$/gm)).toHaveLength(1);
    expect(sql.match(/^commit;$/gm)).toHaveLength(1);
    const begin = sql.search(/^begin;$/m);
    const update = sql.indexOf('update public.boards b set round_wins');
    const rate = sql.lastIndexOf('select public.pool_strength_refresh(null, null, null);'); // the statement, not a comment's mention
    const commit = sql.search(/^commit;$/m);
    expect(begin).toBeGreaterThan(0);
    expect(update).toBeGreaterThan(sql.indexOf('add column if not exists round_ref')); // the columns exist first
    expect(update).toBeGreaterThan(sql.lastIndexOf('create or replace function'));       // every function is in place
    expect(rate).toBeGreaterThan(update);
    expect(commit).toBeGreaterThan(rate);
    // Nothing of the migration is lost: take the inserted block out and the file is the migration again.
    const from = sql.indexOf('-- ── 6b. BACKFILL');
    const to = sql.indexOf('where b.id = v.id;', from) + 'where b.id = v.id;'.length + 2;
    expect(sql.slice(0, from) + sql.slice(to)).toBe(migration);
  });

  it('the migration has exactly one place to put it, and a file without one is refused', () => {
    expect(migration.split(ROUND_MIGRATION_START_MARKER)).toHaveLength(2);
    expect(() => applyRoundScoresSql('begin;\nselect 1;\ncommit;\n', 'set2-rounds-v1', rows)).toThrow(/7\. Start/);
  });
});

describe('medalRoundRow: what a medal can seat', () => {
  const games = [
    { owner: 'a', mid: 10, final: 10 }, { owner: 'a', mid: 20, final: 30 }, { owner: 'a', mid: 40, final: 40 }, // one player, three games
    { owner: 'b', mid: null, final: 5 },   // ended before round 9
    { owner: 'c', mid: 41, final: 10 },    // over the Mid Game cap
    { owner: null, mid: 10, final: 41 },   // over the Final Board cap
    { owner: 'd', mid: null, final: null }, // no round scores: not counted here
  ];
  it('counts the scored games under both caps, their players, and the seats under the per-player cap', () => {
    expect(medalRoundRow(games, STRENGTH_BANDS.Bronze, 2)).toEqual({ games: 4, players: 2, seats: 3 });
    expect(medalRoundRow(games, STRENGTH_BANDS.Silver, 2)).toEqual({ games: 6, players: 4, seats: 5 });
    expect(medalRoundRow(games, null, 2)).toEqual({ games: 6, players: 4, seats: 5 });
  });
});

/**
 * R-STRENGTH-RESCORE-01: after a release that changes combat, the re-score writes only the round scores that moved. A
 * stored round score is the fights won or tied out of 100 against the round's set, stamped with the sets' version.
 */
describe('the re-score compares round scores with what the database holds', () => {
  const R = 'set2-rounds-v1';
  const u = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const fresh = [{ rowId: u(1), wins: 37 }, { rowId: u(2), wins: 0 }, { rowId: u(3), wins: null }];
  const db = (over: Record<number, StoredRoundScore | undefined> = {}): Map<string, StoredRoundScore> => {
    const base: Record<number, StoredRoundScore> = { 1: { wins: 37, ref: R }, 2: { wins: 0, ref: R }, 3: { wins: null, ref: null } };
    const m = new Map<string, StoredRoundScore>();
    for (const n of [1, 2, 3]) { const v = n in over ? over[n] : base[n]; if (v) m.set(u(n), v); }
    return m;
  };

  it('nothing changed: no rows', () => {
    expect(roundRowsThatChanged(fresh, db(), R)).toEqual([]);
  });
  it('a count that moved, a missing score, or a row the database does not know is changed', () => {
    expect(roundRowsThatChanged(fresh, db({ 1: { wins: 52, ref: R } }), R).map((r) => r.rowId)).toEqual([u(1)]);
    expect(roundRowsThatChanged(fresh, db({ 2: { wins: null, ref: null } }), R).map((r) => r.rowId)).toEqual([u(2)]);
    expect(roundRowsThatChanged(fresh, db({ 1: undefined }), R).map((r) => r.rowId)).toEqual([u(1)]);
  });
  it('the same count under other round sets is a different score', () => {
    expect(storedRoundMatches(fresh[0]!, { wins: 37, ref: 'set2-rounds-v0' }, R)).toBe(false);
  });
  it('an unscored board matches only an unscored row', () => {
    expect(storedRoundMatches(fresh[2]!, { wins: null, ref: null }, R)).toBe(true);
    expect(storedRoundMatches(fresh[2]!, { wins: 12, ref: R }, R)).toBe(false);
  });
});
