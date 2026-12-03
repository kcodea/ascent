/**
 * The live opponent pool, read-only, for the board-strength tools (2026-09-30).
 *
 * Only anon REST GETs: `pool_runs` (one row per run) and `boards` (by seed). Nothing is ever written to the
 * backend. The result is cached at `packages/tools/.cache/strength-pool.json` (gitignored) so the reference,
 * backfill and measure steps all read the same snapshot of the pool.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BoardSnapshot } from '@game/sim';
import { toolReadKey } from '../supabaseReadKey';
import type { StoredScore } from './backfillV2.lib';
import type { StoredRoundScore } from './roundScores.lib';

export const POOL_CACHE = 'packages/tools/.cache/strength-pool.json';

export interface LiveBoard {
  /** `boards.id`, the row the backfill UPDATE targets. */
  rowId: string;
  wave: number;
  snapshot: BoardSnapshot;
  /** The score the database holds for this row right now (`boards.strength_*`), for `rescore` to compare a fresh
   *  score against. Absent in a cache fetched before 2026-12-01. */
  stored?: StoredScore;
  /** The ROUND score the database holds for this row (`boards.round_wins` / `round_ref`, R-LOBBY-23), for `rescore`.
   *  Absent in a cache fetched before 2026-12-03. */
  storedRound?: StoredRoundScore;
}
export interface LiveRun {
  key: string;
  author: string;
  userId: string | null;
  setId: string;
  patchPrefix: string;
  eligible: boolean;
  /** Inside the rolling window (pool_runs.live, R-POOL-ROLLING-01): the only runs a table is seated from. */
  live: boolean;
  boards: LiveBoard[];
}
export interface LivePool { fetchedAt: string; runs: LiveRun[] }

/** The backend to read: `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` from the process environment when both are set
 *  (Ship Ascent runs the re-score in a clean worktree that has no `.env` files and passes them in), else from
 *  `apps/web/.env`. */
function env(): { url: string; key: string } {
  const fromFile = (): Record<string, string> => (existsSync('apps/web/.env') ? Object.fromEntries(
    readFileSync('apps/web/.env', 'utf8').split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
  ) : {});
  const p = process.env;
  const e = p.VITE_SUPABASE_URL && p.VITE_SUPABASE_ANON_KEY ? { VITE_SUPABASE_URL: p.VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: p.VITE_SUPABASE_ANON_KEY } : fromFile();
  if (!e.VITE_SUPABASE_URL || !e.VITE_SUPABASE_ANON_KEY) throw new Error('no backend configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, or fill apps/web/.env');
  return { url: e.VITE_SUPABASE_URL, key: toolReadKey(e.VITE_SUPABASE_ANON_KEY) }; // a session-only read since 2026-11-07
}

async function get<T>(path: string): Promise<T> {
  const { url, key } = env();
  const res = await fetch(`${url}/rest/v1/${path}`, { method: 'GET', headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`GET ${path.slice(0, 80)}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/** EVERY row of a GET (R-NET-01): PostgREST answers at most 1,000 rows per request and says nothing when it stops
 *  there, so page with limit/offset until a short page. `path` must carry a stable `order`. Also used by
 *  `npm run newcomer:rate` (anon GETs only). */
export async function getAll<T>(path: string): Promise<T[]> {
  const PAGE = 1000;
  const out: T[] = [];
  for (;;) {
    const rows = await get<T[]>(`${path}&limit=${PAGE}&offset=${out.length}`);
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

interface PoolRunRow { author: string; hero_id: string; seed: number; user_id: string | null; set_id: string; patch_prefix: string; eligible: boolean; live: boolean }
interface BoardRow {
  id: string; author: string | null; hero_id: string; seed: number; wave: number; origin: string | null; snapshot: BoardSnapshot;
  strength_raw: number | string | null; strength_ref: string | null; strength_wave: number | null; strength_carried: { ref?: unknown; rounds?: unknown } | null;
  round_wins: number | string | null; round_ref: string | null;
}

/** A board row's stored round score as plain values (R-LOBBY-23). */
export function storedRoundOf(b: Pick<BoardRow, 'round_wins' | 'round_ref'>): StoredRoundScore {
  const v = b.round_wins;
  const wins = v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  return { wins, ref: b.round_ref ?? null };
}

/** A board row's stored score as plain values (PostgREST may send a numeric as a string). */
export function storedScoreOf(b: Pick<BoardRow, 'strength_raw' | 'strength_ref' | 'strength_wave' | 'strength_carried'>): StoredScore {
  const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const c = b.strength_carried;
  const rounds: Record<string, number> = {};
  if (c && typeof c.rounds === 'object' && c.rounds !== null) {
    for (const [k, v] of Object.entries(c.rounds as Record<string, unknown>)) { const n = num(v); if (n !== null) rounds[k] = n; }
  }
  return {
    raw: num(b.strength_raw), ref: b.strength_ref ?? null, wave: num(b.strength_wave),
    carried: c && typeof c.ref === 'string' ? { ref: c.ref, rounds } : null,
  };
}

/** Fetch every pool run and all of its servable boards (GET only). */
export async function fetchLivePool(): Promise<LivePool> {
  const runRows = await getAll<PoolRunRow>('pool_runs?select=author,hero_id,seed,user_id,set_id,patch_prefix,eligible,live&order=id.asc');
  const runs = new Map<string, LiveRun>();
  for (const r of runRows) {
    const key = `${r.author}|${r.hero_id}|${r.seed}`;
    runs.set(key, { key, author: r.author, userId: r.user_id, setId: r.set_id, patchPrefix: r.patch_prefix, eligible: r.eligible, live: r.live, boards: [] });
  }
  const seeds = [...new Set(runRows.map((r) => r.seed))];
  for (let i = 0; i < seeds.length; i += 40) {
    const chunk = seeds.slice(i, i + 40);
    const rows = await getAll<BoardRow>(`boards?select=id,author,hero_id,seed,wave,origin,snapshot,strength_raw,strength_ref,strength_wave,strength_carried,round_wins,round_ref&seed=in.(${chunk.join(',')})&order=id.asc`);
    for (const b of rows) {
      if (!b.snapshot || !Array.isArray(b.snapshot.minions)) continue; // an EMPTY board is a real round (R-LOBBY-08, 2026-10-17)
      if ((b.origin ?? 'self') === 'synthetic') continue;
      const run = runs.get(`${b.author ?? 'anon'}|${b.hero_id}|${b.seed}`);
      if (!run) continue;
      run.boards.push({ rowId: b.id, wave: b.wave, snapshot: b.snapshot, stored: storedScoreOf(b), storedRound: storedRoundOf(b) });
    }
  }
  for (const r of runs.values()) r.boards.sort((a, b) => a.wave - b.wave || a.rowId.localeCompare(b.rowId));
  return { fetchedAt: new Date().toISOString(), runs: [...runs.values()] };
}

export const LIVE_CACHE_ERROR = 'the cached pool has no live flag: run `npm run strength -- fetch` first';

/** The runs a table can be seated from: eligible, inside the rolling window, of this set, in pool (id) order. */
export function liveRunsOf(pool: LivePool, setId: string): LiveRun[] {
  if (pool.runs.some((r) => typeof r.live !== 'boolean')) throw new Error(LIVE_CACHE_ERROR);
  return pool.runs.filter((r) => r.eligible && r.live && r.setId === setId);
}

export async function loadLivePool(refresh = false): Promise<LivePool> {
  if (!refresh && existsSync(POOL_CACHE)) return JSON.parse(readFileSync(POOL_CACHE, 'utf8')) as LivePool;
  const pool = await fetchLivePool();
  mkdirSync(dirname(POOL_CACHE), { recursive: true });
  writeFileSync(POOL_CACHE, JSON.stringify(pool));
  return pool;
}
