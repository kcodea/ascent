import { SETS, setPlaceName, type SetId } from '@game/content';
import { rowSetId, type CareerRun } from './careerData';

/**
 * A CAREER BY SEASON AND LOCATION (owner 2026-12-22: "add stats for each location in player profiles, so they can filter by
 * location and see games/stats based on those within a season", R-SEASON-06). A game knows its set, and a set knows its
 * season and its place, so both filters read the games already loaded: no new read, and every number on the page (the tiles,
 * the heroes, the trends, the list) is counted from the games that are left. Pure.
 */
export const EVERY = 'all';
/** The season key of a game from before the seasons (The Outskirts and older sets). */
export const BEFORE = 'before';
/** What the page counts. A place is its NAME, so "Cascades" in every season is one choice. */
export interface CareerScope { season: string; place: string }
export const EVERY_GAME: CareerScope = { season: EVERY, place: EVERY };
export interface ScopeOption { value: string; label: string }

const setOf = (id: SetId | null | undefined) => (id ? SETS[id] : undefined);
export const seasonKeyOf = (id: SetId | null | undefined): string | null => { const d = setOf(id); return d ? String(d.season ?? BEFORE) : null; };
export const placeKeyOf = (id: SetId | null | undefined): string | null => { const d = setOf(id); return d ? setPlaceName(d) : null; };

export const inScope = (id: SetId | null | undefined, s: CareerScope): boolean =>
  (s.season === EVERY || seasonKeyOf(id) === s.season) && (s.place === EVERY || placeKeyOf(id) === s.place);

/** The runs a scope counts; the same array for every game, so the page's memos hold. */
export const scopeRuns = (runs: CareerRun[], s: CareerScope): CareerRun[] =>
  (s.season === EVERY && s.place === EVERY ? runs : runs.filter((r) => inScope(r.setId, s)));

/** A practice game's set, from its final board. */
export const boardSetId = (board: unknown): SetId | null => (board ? rowSetId((board as { setId?: unknown }).setId ?? 'set1') : null);

const NEWEST_FIRST = (a: string, b: string): number => (b === BEFORE ? -1 : Number(b)) - (a === BEFORE ? -1 : Number(a));

/** The choices: only seasons and places this player has played, the places following the picked season. Null when there is
 *  nothing to choose between (everything was played at one place in one season). */
export function scopeOptions(runs: readonly CareerRun[], s: CareerScope): { seasons: ScopeOption[]; places: ScopeOption[] } | null {
  const seasons = new Set<string>();
  const every = new Set<string>();
  const places = new Set<string>();
  for (const r of runs) {
    const season = seasonKeyOf(r.setId);
    if (season === null) continue;
    seasons.add(season);
    every.add(placeKeyOf(r.setId)!);
    if (s.season === EVERY || season === s.season) places.add(placeKeyOf(r.setId)!);
  }
  if (seasons.size < 2 && every.size < 2) return null;
  const order = Object.values(SETS).map(setPlaceName);
  return {
    seasons: [{ value: EVERY, label: 'All seasons' }, ...[...seasons].sort(NEWEST_FIRST).map((v) => ({ value: v, label: v === BEFORE ? 'Before Season 0' : `Season ${v}` }))],
    places: [{ value: EVERY, label: 'All locations' }, ...[...places].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((v) => ({ value: v, label: v }))],
  };
}

/** A new season pick keeps the place when it was played there that season, else shows all of its places. */
export function pickSeason(runs: readonly CareerRun[], s: CareerScope, season: string): CareerScope {
  const next = { season, place: s.place };
  return s.place === EVERY || runs.some((r) => inScope(r.setId, next)) ? next : { season, place: EVERY };
}
