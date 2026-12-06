import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTER, buildEditsFile, describeEdit, editCountByRun, editKey, parseDraft, parseStat, putEdit, runRefOf, visibleRuns,
  type PoolRunRow, type SnapEdit,
} from './snapshotViewerModel';

const run = (over: Partial<PoolRunRow> = {}): PoolRunRow => ({
  id: 1, author: 'Sam', hero_id: 'drakko', seed: 42, user_id: null, set_id: 'set2', patch_prefix: '0.1.0+', boards: 12,
  wave_count: 12, first_wave: 1, last_wave: 12, max_gap: 0, tiers_ok: true, eligible: true, live: true,
  strength: 50, strength_early: 40, strength_late: 60, updated_at: '2026-12-01T00:00:00Z', ...over,
});
const ref = runRefOf(run());
const board = { boardId: 'b1', wave: 3 };
const name = (id: string): string => id.toUpperCase();

describe('snapshot viewer edits', () => {
  it('keys one edit per target: a stat change and a removal on the same minion replace each other', () => {
    const setStats: SnapEdit = { kind: 'setStats', run: ref, board, slot: 2, cardId: 'c', from: { attack: 2, health: 2 }, to: { attack: 5, health: 5 } };
    const remove: SnapEdit = { kind: 'removeMinion', run: ref, board, slot: 2, cardId: 'c' };
    let m = putEdit({}, setStats);
    m = putEdit(m, remove);
    expect(Object.values(m)).toEqual([remove]);
    expect(editKey(remove)).toBe('minion:b1:2');
  });

  it('drops a stat edit set back to the stored stats, and an emptied note', () => {
    const m = putEdit({}, { kind: 'setStats', run: ref, board, slot: 0, cardId: 'c', from: { attack: 2, health: 3 }, to: { attack: 4, health: 3 } });
    expect(Object.keys(m)).toHaveLength(1);
    expect(putEdit(m, { kind: 'setStats', run: ref, board, slot: 0, cardId: 'c', from: { attack: 2, health: 3 }, to: { attack: 2, health: 3 } })).toEqual({});
    const n = putEdit({}, { kind: 'note', run: ref, text: 'odd run' });
    expect(putEdit(n, { kind: 'note', run: ref, text: '  ' })).toEqual({});
  });

  it('counts edits per run', () => {
    let m = putEdit({}, { kind: 'removeMinion', run: ref, board, slot: 0, cardId: 'c' });
    m = putEdit(m, { kind: 'note', run: ref, text: 'x' });
    expect(editCountByRun(m).get('Sam|drakko|42')).toBe(2);
  });

  it('writes plain sentences and a sorted work order', () => {
    let m = putEdit({}, { kind: 'setStats', run: ref, board: { boardId: 'b9', wave: 9 }, slot: 1, cardId: 'imp', from: { attack: 1, health: 1 }, to: { attack: 9, health: 9 } });
    m = putEdit(m, { kind: 'removeRun', run: ref });
    const f = buildEditsFile(m, new Date('2026-12-06T10:00:00Z'), name, name);
    expect(f.count).toBe(2);
    expect(f.edits.map((e) => e.kind)).toEqual(['removeRun', 'setStats']);
    expect(f.summary[1]).toBe('Set IMP (slot 2) in round 9 of the DRAKKO run by Sam (seed 42) from 1/1 to 9/9.');
    expect(describeEdit({ kind: 'removeRun', run: ref, note: 'cheese' }, name, name)).toBe('Remove the whole DRAKKO run by Sam (seed 42). Note: cheese');
    for (const s of f.summary) expect(s).not.toMatch(/—|--/);
  });
});

describe('snapshot viewer list', () => {
  const rows = [run({ id: 1, strength: 10 }), run({ id: 2, author: 'Mia', seed: 7, strength: 90, eligible: false }), run({ id: 3, hero_id: 'fi', seed: 9, strength: null })];

  it('filters by text (including hero names), hero and seat state', () => {
    const none = new Map<string, number>();
    expect(visibleRuns(rows, { ...DEFAULT_FILTER, text: 'mia' }, 'newest', none, name).map((r) => r.id)).toEqual([2]);
    expect(visibleRuns(rows, { ...DEFAULT_FILTER, text: 'FI' }, 'newest', none, name).map((r) => r.id)).toEqual([3]);
    expect(visibleRuns(rows, { ...DEFAULT_FILTER, eligibility: 'ineligible' }, 'newest', none, name).map((r) => r.id)).toEqual([2]);
    expect(visibleRuns(rows, { ...DEFAULT_FILTER, editedOnly: true }, 'newest', new Map([['Sam|fi|9', 1]]), name).map((r) => r.id)).toEqual([3]);
  });

  it('filters by a strength range, inclusive, on the chosen strength, hiding unrated runs', () => {
    const none = new Map<string, number>();
    const ids = (f: Partial<typeof DEFAULT_FILTER>): number[] => visibleRuns(rows, { ...DEFAULT_FILTER, ...f }, 'strongest', none, name).map((r) => r.id);
    expect(ids({ strengthMin: 10, strengthMax: 50 })).toEqual([1]);
    expect(ids({ strengthMin: 11 })).toEqual([2]);
    expect(ids({ strengthMax: 90 })).toEqual([2, 1]);
    expect(ids({ strengthMin: 39, strengthMax: 41, strengthKind: 'strength_early' })).toEqual([2, 1, 3]); // all early 40; run 3 is unrated overall only
    expect(ids({})).toEqual([2, 1, 3]);
  });

  it('sorts by strength with unrated last when strongest', () => {
    expect(visibleRuns(rows, DEFAULT_FILTER, 'strongest', new Map(), name).map((r) => r.id)).toEqual([2, 1, 3]);
    expect(visibleRuns(rows, DEFAULT_FILTER, 'weakest', new Map(), name).map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it('sorts by early and late strength, unrated last both ways', () => {
    const rs = [run({ id: 1, strength_early: 20, strength_late: 90 }), run({ id: 2, strength_early: 80, strength_late: null }), run({ id: 3, strength_early: 50, strength_late: 10 })];
    const ids = (s: Parameters<typeof visibleRuns>[2]): number[] => visibleRuns(rs, DEFAULT_FILTER, s, new Map(), name).map((r) => r.id);
    expect(ids('strongEarly')).toEqual([2, 3, 1]);
    expect(ids('weakEarly')).toEqual([1, 3, 2]);
    expect(ids('strongLate')).toEqual([1, 3, 2]);
    expect(ids('weakLate')).toEqual([3, 1, 2]);
  });
});

describe('snapshot viewer inputs', () => {
  it('accepts whole numbers only', () => {
    expect(parseStat(' 12 ')).toBe(12);
    expect(parseStat('0')).toBe(0);
    expect(parseStat('-1')).toBeNull();
    expect(parseStat('1.5')).toBeNull();
    expect(parseStat('')).toBeNull();
    expect(parseStat('99999')).toBeNull();
  });

  it('restores a saved draft and drops malformed entries', () => {
    const good: SnapEdit = { kind: 'removeRun', run: ref };
    const raw = JSON.stringify({ a: good, b: { kind: 'explode', run: ref }, c: { kind: 'removeRun' } });
    expect(parseDraft(raw)).toEqual({ [editKey(good)]: good });
    expect(parseDraft('not json')).toEqual({});
    expect(parseDraft(null)).toEqual({});
  });
});
