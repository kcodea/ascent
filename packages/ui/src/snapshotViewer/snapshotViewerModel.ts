/**
 * SNAPSHOT VIEWER: the pure half (owner ask 2026-12-06: "a snapshot viewer tool that allows us to see all
 * snapshots visually. we will use this to modify/remove snapshots by making adjustments and sharing them with you").
 *
 * The viewer never writes to the database. The owner marks EDITS (remove a run, remove one round's board, remove a
 * minion, set a minion's stats, leave a note); "Send to Claude" writes them as one work order file
 * (`.local/snapshot-edits/edits.json`, see `apps/web/snapshotEditsPlugin.ts`), and a Claude session previews and
 * applies them with the owner watching. Everything here is a pure function so it is unit-tested without a browser.
 */

/** One row of `pool_runs`: a recorded run the lobby can seat. `author|hero_id|seed` is its identity. */
export interface PoolRunRow {
  id: number;
  author: string;
  hero_id: string;
  seed: number;
  user_id: string | null;
  set_id: string;
  patch_prefix: string;
  boards: number;
  wave_count: number;
  first_wave: number;
  last_wave: number;
  max_gap: number;
  tiers_ok: boolean;
  eligible: boolean;
  live: boolean | null;
  strength: number | null;
  strength_early: number | null;
  strength_late: number | null;
  updated_at: string;
}

/** The columns the run list reads (never `boards.snapshot`, which is the heavy part). */
export const RUN_COLUMNS = [
  'id', 'author', 'hero_id', 'seed', 'user_id', 'set_id', 'patch_prefix', 'boards', 'wave_count', 'first_wave',
  'last_wave', 'max_gap', 'tiers_ok', 'eligible', 'live', 'strength', 'strength_early', 'strength_late', 'updated_at',
] as const;

/** Identifies a run in an edit. `poolRunId` is a convenience; `author|heroId|seed` is what the apply step keys on. */
export interface RunRef { poolRunId: number; author: string; heroId: string; seed: number }

export const runRefOf = (r: PoolRunRow): RunRef => ({ poolRunId: r.id, author: r.author, heroId: r.hero_id, seed: Number(r.seed) });
export const runKeyOf = (r: RunRef | PoolRunRow): string =>
  'hero_id' in r ? `${r.author}|${r.hero_id}|${r.seed}` : `${r.author}|${r.heroId}|${r.seed}`;

export interface Stats { attack: number; health: number }

/** A board's place in its run: the `boards` row id (uuid) plus its round, so a reader can follow it by eye. */
export interface BoardRef { boardId: string; wave: number }

export type SnapEdit =
  | { kind: 'removeRun'; run: RunRef; note?: string }
  | { kind: 'removeMinion'; run: RunRef; board: BoardRef; slot: number; cardId: string; note?: string }
  | { kind: 'setStats'; run: RunRef; board: BoardRef; slot: number; cardId: string; from: Stats; to: Stats; note?: string }
  | { kind: 'note'; run: RunRef; board?: BoardRef; text: string };

/** A stable key per edit TARGET: one edit per target (a new edit on the same target replaces the old one), except
 *  that a minion can carry a stat change OR a removal, never both. */
export function editKey(e: SnapEdit): string {
  const run = runKeyOf(e.run);
  switch (e.kind) {
    case 'removeRun': return `run:${run}`;
    case 'removeMinion':
    case 'setStats': return `minion:${e.board.boardId}:${e.slot}`;
    case 'note': return e.board ? `note:${e.board.boardId}` : `note:${run}`;
  }
}

export type EditMap = Record<string, SnapEdit>;

/** Add or replace an edit. A `setStats` back to the original stats removes the edit instead. Pure. */
export function putEdit(map: EditMap, e: SnapEdit): EditMap {
  const key = editKey(e);
  if (e.kind === 'setStats' && e.from.attack === e.to.attack && e.from.health === e.to.health) return dropEdit(map, key);
  if (e.kind === 'note' && !e.text.trim()) return dropEdit(map, key);
  return { ...map, [key]: e };
}

export function dropEdit(map: EditMap, key: string): EditMap {
  if (!(key in map)) return map;
  const next = { ...map };
  delete next[key];
  return next;
}

/** The edit on one minion slot, if any. */
export const minionEditOf = (map: EditMap, boardId: string, slot: number): SnapEdit | undefined => map[`minion:${boardId}:${slot}`];

/** How many edits touch a run (the list shows a marker on edited runs). */
export function editCountByRun(map: EditMap): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of Object.values(map)) {
    const k = runKeyOf(e.run);
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export type RunSort = 'newest' | 'oldest' | 'strongest' | 'weakest' | 'strongEarly' | 'weakEarly' | 'strongLate' | 'weakLate' | 'longest' | 'edited';

/** The strength columns of the run list: the sort pair each column header toggles between (high first). */
export const STRENGTH_COLUMNS: readonly { kind: StrengthKind; title: string; sub: string; high: RunSort; low: RunSort }[] = [
  { kind: 'strength', title: 'Game', sub: 'all rounds', high: 'strongest', low: 'weakest' },
  { kind: 'strength_early', title: 'Early', sub: 'R1-9', high: 'strongEarly', low: 'weakEarly' },
  { kind: 'strength_late', title: 'Late', sub: 'R10+', high: 'strongLate', low: 'weakLate' },
];

export interface RunFilter {
  text: string;
  hero: string; // 'all' or a hero id
  set: string; // 'all' or a set id
  patch: string; // 'all' or a patch prefix
  eligibility: 'all' | 'eligible' | 'ineligible';
  editedOnly: boolean;
  /** Strength range (the 1-100 percentile on `pool_runs`), inclusive; null = open on that side. With either bound set,
   *  unrated runs are hidden (they have no number to compare). */
  strengthMin: number | null;
  strengthMax: number | null;
  /** Which strength the range reads: the whole run, its early rounds (1-9) or its late rounds (10+). */
  strengthKind: StrengthKind;
}

export type StrengthKind = 'strength' | 'strength_early' | 'strength_late';

export const DEFAULT_FILTER: RunFilter = {
  text: '', hero: 'all', set: 'all', patch: 'all', eligibility: 'all', editedOnly: false,
  strengthMin: null, strengthMax: null, strengthKind: 'strength',
};

/** The quick ranges offered as chips (inclusive). */
export const STRENGTH_BANDS: readonly { label: string; min: number; max: number }[] = [
  { label: '1-25', min: 1, max: 25 }, { label: '26-50', min: 26, max: 50 }, { label: '51-75', min: 51, max: 75 }, { label: '76-100', min: 76, max: 100 },
];

/** Filter + sort the run list. `heroName` lets the text search match hero NAMES, not only ids. Pure. */
export function visibleRuns(
  rows: readonly PoolRunRow[], f: RunFilter, sort: RunSort, edits: Map<string, number>, heroName: (id: string) => string,
): PoolRunRow[] {
  const q = f.text.trim().toLowerCase();
  const out = rows.filter((r) => {
    if (f.hero !== 'all' && r.hero_id !== f.hero) return false;
    if (f.set !== 'all' && r.set_id !== f.set) return false;
    if (f.patch !== 'all' && r.patch_prefix !== f.patch) return false;
    if (f.eligibility === 'eligible' && !r.eligible) return false;
    if (f.eligibility === 'ineligible' && r.eligible) return false;
    if (f.editedOnly && !edits.get(runKeyOf(r))) return false;
    if (f.strengthMin != null || f.strengthMax != null) {
      const v = r[f.strengthKind];
      if (v == null) return false;
      const n = Math.round(v);
      if (f.strengthMin != null && n < f.strengthMin) return false;
      if (f.strengthMax != null && n > f.strengthMax) return false;
    }
    if (q) {
      const hay = `${r.author} ${r.hero_id} ${heroName(r.hero_id)} ${r.seed} ${r.id}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const str = (r: PoolRunRow, k: StrengthKind = 'strength'): number => r[k] ?? -1;
  // Weakest-first puts unrated runs at the bottom too (they have no number to be weak with).
  const low = (k: StrengthKind) => (a: PoolRunRow, b: PoolRunRow): number => (a[k] == null ? 1 : 0) - (b[k] == null ? 1 : 0) || str(a, k) - str(b, k) || a.id - b.id;
  const cmp: Record<RunSort, (a: PoolRunRow, b: PoolRunRow) => number> = {
    newest: (a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id,
    oldest: (a, b) => a.updated_at.localeCompare(b.updated_at) || a.id - b.id,
    strongest: (a, b) => str(b) - str(a) || b.id - a.id,
    weakest: low('strength'),
    strongEarly: (a, b) => str(b, 'strength_early') - str(a, 'strength_early') || b.id - a.id,
    weakEarly: low('strength_early'),
    strongLate: (a, b) => str(b, 'strength_late') - str(a, 'strength_late') || b.id - a.id,
    weakLate: low('strength_late'),
    longest: (a, b) => b.wave_count - a.wave_count || b.id - a.id,
    edited: (a, b) => (edits.get(runKeyOf(b)) ?? 0) - (edits.get(runKeyOf(a)) ?? 0) || b.id - a.id,
  };
  return out.sort(cmp[sort]);
}

/** One plain sentence per edit, for the work order and the pending list. `cardName` maps a card id to its name. */
export function describeEdit(e: SnapEdit, heroName: (id: string) => string, cardName: (id: string) => string): string {
  const run = `${heroName(e.run.heroId)} run by ${e.run.author} (seed ${e.run.seed})`;
  const note = e.kind !== 'note' && e.note ? ` Note: ${e.note}` : '';
  switch (e.kind) {
    case 'removeRun': return `Remove the whole ${run}.${note}`;
    case 'removeMinion': return `Remove ${cardName(e.cardId)} (slot ${e.slot + 1}) from round ${e.board.wave} of the ${run}.${note}`;
    case 'setStats': return `Set ${cardName(e.cardId)} (slot ${e.slot + 1}) in round ${e.board.wave} of the ${run} from ${e.from.attack}/${e.from.health} to ${e.to.attack}/${e.to.health}.${note}`;
    case 'note': return `Note on ${e.board ? `round ${e.board.wave} of the ` : 'the '}${run}: ${e.text}`;
  }
}

/** The work order file. `summary` is for a human; `edits` is what the apply step reads. Order: runs, then by
 *  run and round, so a reader walks it like the viewer. */
export interface EditsFile {
  v: 1;
  createdAt: string;
  count: number;
  summary: string[];
  edits: SnapEdit[];
}

const KIND_ORDER: Record<SnapEdit['kind'], number> = { removeRun: 0, removeMinion: 1, setStats: 2, note: 3 };

export function sortedEdits(map: EditMap): SnapEdit[] {
  const waveOf = (e: SnapEdit): number => ('board' in e && e.board ? e.board.wave : 0);
  const slotOf = (e: SnapEdit): number => ('slot' in e ? e.slot : -1);
  return Object.values(map).sort((a, b) =>
    runKeyOf(a.run).localeCompare(runKeyOf(b.run)) || waveOf(a) - waveOf(b) || slotOf(a) - slotOf(b)
    || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

export function buildEditsFile(map: EditMap, now: Date, heroName: (id: string) => string, cardName: (id: string) => string): EditsFile {
  const edits = sortedEdits(map);
  return { v: 1, createdAt: now.toISOString(), count: edits.length, summary: edits.map((e) => describeEdit(e, heroName, cardName)), edits };
}

/** Parse a stat box: a whole number 0..9999, else null (the box then shows the bad value but no edit is made). */
export function parseStat(raw: string): number | null {
  const t = raw.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  return Number(t);
}

/** Load the saved draft (localStorage); anything malformed is dropped, never thrown. */
export function parseDraft(raw: string | null): EditMap {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: EditMap = {};
    for (const e of Object.values(v as Record<string, unknown>)) {
      if (isEdit(e)) out[editKey(e)] = e;
    }
    return out;
  } catch {
    return {};
  }
}

const KINDS = new Set(['removeRun', 'removeMinion', 'setStats', 'note']);

export function isEdit(e: unknown): e is SnapEdit {
  if (!e || typeof e !== 'object') return false;
  const x = e as { kind?: unknown; run?: { author?: unknown; heroId?: unknown; seed?: unknown } };
  return typeof x.kind === 'string' && KINDS.has(x.kind) && !!x.run
    && typeof x.run.author === 'string' && typeof x.run.heroId === 'string' && typeof x.run.seed === 'number';
}
