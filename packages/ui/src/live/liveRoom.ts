/**
 * THE LIVE ROOM, the logic (owner 2026-12-03: "I like the live view with the focused, furthest game or most exciting game
 * or something like that, or highest ranked game. Maybe we can have some logic there"; R-LIVE-ROOM-FEATURED-01,
 * R-LIVE-ROOM-EVENTS-01). Pure: no store, no clock of its own (every `now` is passed in), so the tests pin it exactly.
 *
 * THE HEAT ORDER (`compareHeat`, one deterministic order used by the featured banner, the rail's HOTTEST tab and
 * Prev / Next): a hotter game sorts first by, in turn,
 *   1. a FINAL TWO (a lobby game with two players left) beats any other game;
 *   2. FEWER PLAYERS LEFT (further along the elimination) beats more (a game with no place known counts as 9 left);
 *   3. a HIGHER ROUND beats a lower one;
 *   4. a HIGHER RANK beats a lower one (medal and division, then rank points, then rating);
 *   5. MORE WATCHERS beats fewer;
 *   6. ties broken by the game id (alphabetical), so the order never flickers between two equal games.
 * A finished game (phase `end`) is never hot: it sorts after every live one.
 *
 * THE FEATURED GAME (`pickFeatured`): the hottest game, held for at least `FEATURE_HOLD_MS` (30 s) so the banner does not
 * jump at every listing. It changes sooner only when the held game is gone or ended, or when a FINAL TWO appears and the
 * held game is not one.
 *
 * MOMENTS (`detectEvents`): what changed between two listings of the same game. A knockout (fewer players left), a final
 * two (two left, more before), a triple (the status's triple tally rose), a fight starting (phase to combat). A game seen
 * for the first time raises nothing (no burst of stale moments when the page opens). Moments age out after
 * `EVENT_TTL_MS`.
 */
import { parseGameStatus, type FriendGameStatus } from '../friends/gameStatus';
import type { LiveGameRow } from './liveRemote';
import { DUOS_LIVE_PREFIX, VERSUS_LIVE_PREFIX } from './liveTargets';

/** The least time a featured game stays featured (unless a Final Two appears or it ends). */
export const FEATURE_HOLD_MS = 30_000;
/** How long a moment (knockout, triple, fight, final two) stays "hot". */
export const EVENT_TTL_MS = 90_000;
/** A game with no known place counts as this many players left. */
const UNKNOWN_LEFT = 9;

/** The moments. `rune`, `ancient`, `tier`, `streak` and `friend` (owner 2026-12-04, R-SPECTATE-POPUPS-02) read the
 *  listing's optional status fields; an older sender has none and raises none of them. `friend` is any game appearing
 *  (it pops up only when a friend plays it). A Gild IS the triple tally, so there is no separate gild moment. */
export type LiveEventKind = 'final2' | 'knockout' | 'triple' | 'fight' | 'rune' | 'ancient' | 'tier' | 'streak' | 'friend';
export const LIVE_EVENT_KINDS: readonly LiveEventKind[] = ['final2', 'knockout', 'triple', 'fight', 'rune', 'ancient', 'tier', 'streak', 'friend'];
/** A win streak is a moment at these lengths. */
export const STREAK_MOMENTS: readonly number[] = [3, 5, 7];
export interface LiveEvent {
  kind: LiveEventKind;
  gameId: string;
  at: number;
  /** Players left after a knockout or at a final two. */
  left?: number | null;
  /** The foe of a fight. */
  foe?: string | null;
  /** The rune picked (its id). */
  rune?: string | null;
  /** The Ancient picked (its id). */
  ancient?: string | null;
  /** The tier reached (6 or 7). */
  tier?: number;
  /** The win streak reached. */
  streak?: number;
}

/** The status the game's player sent, cleaned (null for a Versus room or an older client). */
export const statusOfRow = (r: Pick<LiveGameRow, 'status'>): FriendGameStatus | null => parseGameStatus(r.status);

/** Players still in, when the listing says (a lobby game's place). */
export function leftOf(r: Pick<LiveGameRow, 'status' | 'phase'>): number | null {
  if (r.phase === 'end') return null;
  return statusOfRow(r)?.place?.left ?? null;
}

/** A Final Two: a live lobby game with exactly two players left. */
export const isFinalTwo = (r: Pick<LiveGameRow, 'status' | 'phase'>): boolean => leftOf(r) === 2;

/** The row is a Versus match or a Ranked Duos team (watched from its stands). */
export const isRoomRow = (r: Pick<LiveGameRow, 'game_id'>): boolean =>
  r.game_id.startsWith(VERSUS_LIVE_PREFIX) || r.game_id.startsWith(DUOS_LIVE_PREFIX);

/** The heat order (see the header). Negative when `a` is hotter. Pure and total. */
export function compareHeat(a: LiveGameRow, b: LiveGameRow): number {
  const endA = a.phase === 'end' ? 1 : 0;
  const endB = b.phase === 'end' ? 1 : 0;
  if (endA !== endB) return endA - endB;
  const f2 = (isFinalTwo(b) ? 1 : 0) - (isFinalTwo(a) ? 1 : 0);
  if (f2) return f2;
  const left = (leftOf(a) ?? UNKNOWN_LEFT) - (leftOf(b) ?? UNKNOWN_LEFT);
  if (left) return left;
  if (a.round !== b.round) return b.round - a.round;
  if (a.division_index !== b.division_index) return b.division_index - a.division_index;
  if (a.rank_points !== b.rank_points) return b.rank_points - a.rank_points;
  if (a.rating !== b.rating) return b.rating - a.rating;
  if (a.spectators !== b.spectators) return b.spectators - a.spectators;
  return a.game_id < b.game_id ? -1 : a.game_id > b.game_id ? 1 : 0;
}

/** The rows, hottest first (a new array). */
export const byHeat = (rows: readonly LiveGameRow[]): LiveGameRow[] => [...rows].sort(compareHeat);

export interface Featured {
  gameId: string;
  /** When it became featured (ms). */
  since: number;
}

/** The featured game now, given the one held before (see the header). Null when nothing live is listed. */
export function pickFeatured(rows: readonly LiveGameRow[], held: Featured | null, now: number): Featured | null {
  const live = rows.filter((r) => r.phase !== 'end');
  if (live.length === 0) return null;
  const top = byHeat(live)[0]!;
  const cur = held ? live.find((r) => r.game_id === held.gameId) : undefined;
  if (!held || !cur) return { gameId: top.game_id, since: now };
  if (top.game_id === cur.game_id) return held;
  if (isFinalTwo(top) && !isFinalTwo(cur)) return { gameId: top.game_id, since: now };
  if (now - held.since >= FEATURE_HOLD_MS) return { gameId: top.game_id, since: now };
  return held;
}

/** The moments between the last listing (`prev`, by game id) and this one. Pure. */
export function detectEvents(prev: ReadonlyMap<string, LiveGameRow>, next: readonly LiveGameRow[], now: number): LiveEvent[] {
  const out: LiveEvent[] = [];
  for (const r of next) {
    const p = prev.get(r.game_id);
    // A game appearing (never on the first listing: no burst when the page opens).
    if (!p && prev.size > 0 && r.phase !== 'end') { out.push({ kind: 'friend', gameId: r.game_id, at: now }); continue; }
    if (!p || r.phase === 'end') continue;
    const sp = statusOfRow(p);
    const sn = statusOfRow(r);
    if ((sn?.runes ?? 0) > (sp?.runes ?? 0)) out.push({ kind: 'rune', gameId: r.game_id, at: now, rune: sn?.rune ?? null });
    if (sn?.ancient && sn.ancient !== sp?.ancient) out.push({ kind: 'ancient', gameId: r.game_id, at: now, ancient: sn.ancient });
    const tierWas = sp?.tier ?? 0;
    const tierNow = sn?.tier ?? 0;
    if (tierNow > tierWas && tierNow >= 6 && tierWas > 0) out.push({ kind: 'tier', gameId: r.game_id, at: now, tier: tierNow });
    const st = sn?.streak ?? 0;
    if (st > (sp?.streak ?? 0) && STREAK_MOMENTS.includes(st)) out.push({ kind: 'streak', gameId: r.game_id, at: now, streak: st });
    const was = leftOf(p);
    const is = leftOf(r);
    if (was != null && is != null && is < was) {
      out.push({ kind: is === 2 ? 'final2' : 'knockout', gameId: r.game_id, at: now, left: is });
    }
    const tp = statusOfRow(p)?.triples ?? 0;
    const tn = statusOfRow(r)?.triples ?? 0;
    if (tn > tp) out.push({ kind: 'triple', gameId: r.game_id, at: now });
    if (p.phase !== 'combat' && r.phase === 'combat') out.push({ kind: 'fight', gameId: r.game_id, at: now, foe: statusOfRow(r)?.foe ?? null });
  }
  return out;
}

/** The moments still fresh, newest first, at most one of each kind per game. */
export function freshEvents(events: readonly LiveEvent[], now: number): LiveEvent[] {
  const seen = new Set<string>();
  return [...events].filter((e) => now - e.at < EVENT_TTL_MS).sort((a, b) => b.at - a.at)
    .filter((e) => { const k = `${e.kind}|${e.gameId}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

export type HotKind = 'knockout' | 'triple' | 'final2' | 'watched' | 'fight';
export interface HotCard { kind: HotKind; row: LiveGameRow; event: LiveEvent | null }

/**
 * HOT RIGHT NOW: up to `max` cards, one game each, never the featured one. In order: the newest knockout, the newest
 * triple, another Final Two, the most watched game (at least one watcher), then a fight (the newest fight start, else
 * the hottest game fighting now).
 */
export function hotCards(rows: readonly LiveGameRow[], events: readonly LiveEvent[], featuredId: string | null, now: number, max = 4): HotCard[] {
  const live = byHeat(rows.filter((r) => r.phase !== 'end'));
  const byId = new Map(live.map((r) => [r.game_id, r]));
  const used = new Set<string>(featuredId ? [featuredId] : []);
  const out: HotCard[] = [];
  const take = (kind: HotKind, row: LiveGameRow | undefined, event: LiveEvent | null): void => {
    if (!row || used.has(row.game_id) || out.length >= max) return;
    used.add(row.game_id);
    out.push({ kind, row, event });
  };
  const fresh = freshEvents(events, now);
  const newest = (k: LiveEventKind): LiveEvent | undefined => fresh.find((e) => e.kind === k && byId.has(e.gameId) && !used.has(e.gameId));
  const ko = newest('knockout');
  take('knockout', ko && byId.get(ko.gameId), ko ?? null);
  const tri = newest('triple');
  take('triple', tri && byId.get(tri.gameId), tri ?? null);
  take('final2', live.find((r) => isFinalTwo(r) && !used.has(r.game_id)), null);
  const watched = [...live].filter((r) => r.spectators > 0 && !used.has(r.game_id)).sort((a, b) => b.spectators - a.spectators || compareHeat(a, b))[0];
  take('watched', watched, null);
  const fe = newest('fight');
  take('fight', (fe && byId.get(fe.gameId)) ?? live.find((r) => r.phase === 'combat' && !used.has(r.game_id)), fe ?? null);
  return out;
}

/** The event tag a game wears right now (the rail's tile): its freshest moment, else Final 2 / Fight from its state. */
export function tagOf(r: LiveGameRow, events: readonly LiveEvent[], now: number): LiveEventKind | null {
  if (r.phase === 'end') return null;
  const e = freshEvents(events, now).find((x) => x.gameId === r.game_id && x.kind !== 'friend');
  if (e) return e.kind;
  if (isFinalTwo(r)) return 'final2';
  if (r.phase === 'combat') return 'fight';
  return null;
}

/** The most watchers a game takes (the server's cap). */
const WATCH_CAP = 20;

/**
 * WATCH NEXT (R-SPECTATE-WATCHNEXT-01): the game to offer when the watched one ends: the featured game, else the hottest
 * live one; never the game that just ended (`endedId`, its id or its room reference) and never a full one. Null: none.
 */
export function watchNextOf(rows: readonly LiveGameRow[], featured: Featured | null, endedId: string | null, focus?: DirectorFocus | null): LiveGameRow | null {
  const ok = (r: LiveGameRow): boolean => r.phase !== 'end' && r.spectators < WATCH_CAP && r.game_id !== endedId && !(endedId && r.game_id.endsWith(`:${endedId}`));
  // With Auto-follow's focuses chosen (R-SPECTATE-DIRECTOR-01), the director's top game is next.
  if (focus && directorActive(focus)) return byDirector(rows.filter(ok), focus)[0] ?? null;
  const f = featured ? rows.find((r) => r.game_id === featured.gameId) : undefined;
  if (f && ok(f)) return f;
  return byHeat(rows.filter(ok))[0] ?? null;
}

// ── THE AUTO-DIRECTOR (owner 2026-12-04: "having auto director settings could be cool, like choosing what you want to
//    focus on, games that are in shop or combat, or games with high APM or gold or something or high stats";
//    R-SPECTATE-DIRECTOR-01) ─────────────────────────────────────────────────────────────────────────────────────────

/** What Auto-follow focuses on. Every focus off = the heat order (the featured game), as before. */
export interface DirectorFocus {
  /** Prefer games in a fight, or in the shop ('any': no preference). */
  phase: 'any' | 'fight' | 'shop';
  final2: boolean;
  rank: boolean;
  watched: boolean;
  action: boolean;
  gold: boolean;
  power: boolean;
  close: boolean;
}
export const DIRECTOR_DEFAULT: DirectorFocus = { phase: 'any', final2: false, rank: false, watched: false, action: false, gold: false, power: false, close: false };
/** The least time a directed game is held (the same anti-flicker rule as the featured game). */
export const DIRECTOR_HOLD_MS = FEATURE_HOLD_MS;
/** A focus is on (the phase counts when it prefers one). */
export const directorActive = (f: DirectorFocus): boolean => f.phase !== 'any' || f.final2 || f.rank || f.watched || f.action || f.gold || f.power || f.close;

/**
 * The director's score for each live game: every chosen focus adds 0 to 1, a game's value over the best value among
 * the live games (so no focus drowns another), and the phase and Final 2 focuses add 1 when they match. A game that does
 * not send a field (an older client) scores 0 on that focus. Close games: the lower the Health the higher (30 = 0).
 * Pure.
 */
export function directorScores(rows: readonly LiveGameRow[], f: DirectorFocus): Map<string, number> {
  const live = rows.filter((r) => r.phase !== 'end');
  const st = new Map(live.map((r) => [r.game_id, statusOfRow(r)]));
  const val = (r: LiveGameRow, k: 'apm' | 'gold' | 'power'): number => st.get(r.game_id)?.[k] ?? 0;
  const max = (get: (r: LiveGameRow) => number): number => Math.max(0, ...live.map(get));
  const rel = (v: number, m: number): number => (m > 0 ? v / m : 0);
  const mRank = max((r) => r.division_index + 1);
  const mWatch = max((r) => r.spectators);
  const mApm = max((r) => val(r, 'apm'));
  const mGold = max((r) => val(r, 'gold'));
  const mPow = max((r) => val(r, 'power'));
  const out = new Map<string, number>();
  for (const r of live) {
    let s = 0;
    if (f.phase === 'fight' && r.phase === 'combat') s += 1;
    if (f.phase === 'shop' && r.phase === 'shop') s += 1;
    if (f.final2 && isFinalTwo(r)) s += 1;
    if (f.rank) s += rel(r.division_index + 1, mRank);
    if (f.watched) s += rel(r.spectators, mWatch);
    if (f.action) s += rel(val(r, 'apm'), mApm);
    if (f.gold) s += rel(val(r, 'gold'), mGold);
    if (f.power) s += rel(val(r, 'power'), mPow);
    if (f.close) { const h = st.get(r.game_id)?.health; if (h != null) s += Math.max(0, Math.min(1, 1 - h / 30)); }
    out.set(r.game_id, Math.round(s * 1e6) / 1e6);
  }
  return out;
}

/** The live games in the director's order: score, then the heat order (which ends on the game id). Pure. */
export function byDirector(rows: readonly LiveGameRow[], f: DirectorFocus): LiveGameRow[] {
  const live = rows.filter((r) => r.phase !== 'end');
  if (!directorActive(f)) return byHeat(live);
  const sc = directorScores(live, f);
  return [...live].sort((a, b) => (sc.get(b.game_id)! - sc.get(a.game_id)!) || compareHeat(a, b));
}

/**
 * The game Auto-follow watches now, given the one it holds: the director's top game, held at least `DIRECTOR_HOLD_MS`.
 * It moves sooner only when the held game is gone or ended, or (with the Final 2 focus) a Final 2 appears and the held
 * game is not one. Null when nothing live is listed. Pure.
 */
export function pickDirected(rows: readonly LiveGameRow[], f: DirectorFocus, held: Featured | null, now: number, full: (r: LiveGameRow) => boolean = () => false): Featured | null {
  const order = byDirector(rows, f).filter((r) => !full(r));
  const top = order[0];
  if (!top) return null;
  const cur = held ? order.find((r) => r.game_id === held.gameId) : undefined;
  if (!held || !cur) return { gameId: top.game_id, since: now };
  if (top.game_id === cur.game_id) return held;
  if (f.final2 && isFinalTwo(top) && !isFinalTwo(cur)) return { gameId: top.game_id, since: now };
  if (now - held.since >= DIRECTOR_HOLD_MS) return { gameId: top.game_id, since: now };
  return held;
}
