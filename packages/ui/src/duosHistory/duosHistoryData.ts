/**
 * DUOS MATCH HISTORY, the client half (owner 2026-10-29: "we're going to want to start capturing duo's match history as
 * well"; R-DUOS-HISTORY-01). Recent Games' DUOS tab reads the signed-in player's finished Duos games (Ranked Duos and
 * Versus Duos) from `duos_match_history`: one row per game, written by the Cloudflare room at the end of the game (see
 * `supabase/migrations/2026-11-13-duos-match-history.sql`), readable only by the players who were in it (RLS).
 *
 * This module is the read and the pure view helpers (who is "you", who is your teammate, the band of a team placement);
 * `DuosGameCard.tsx` renders it with the shared game card.
 */
import { getHero, parseDuosHistory, type DuosHistoryMember, type DuosHistoryRecord, type DuosHistoryTeam } from '@game/sim';
import { sessionReady, supabaseClient } from '../remoteBoards';
import type { GameBand } from '../GameCard';
import { countTribes, topCount, type GamesSummary, type PlaceMark } from '../gamesSummary';

/** How many games the tab lists (the Career's and Recent Games' own row count). */
export const DUOS_ROWS = 50;
const FETCH_TIMEOUT_MS = 4000;

/** The live team's rating change on a rated Ranked Duos game (`duos_rank_results`, stamped when the game was stored). */
export interface DuosRankChange {
  divisionBefore: number;
  pointsBefore: number;
  divisionAfter: number;
  pointsAfter: number;
  delta: number;
  promoted: boolean;
  demoted: boolean;
}

export interface DuosGameRow {
  matchId: string;
  mode: DuosHistoryRecord['mode'];
  startedAt: string | null;
  completedAt: string | null;
  endRound: number;
  /** Null on an unrated game (or Versus Duos). */
  rank: DuosRankChange | null;
  record: DuosHistoryRecord;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parseRankChange(v: unknown): DuosRankChange | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const db = num(o.divisionBefore);
  const delta = num(o.delta);
  if (db === null || delta === null) return null;
  return {
    divisionBefore: db, pointsBefore: num(o.pointsBefore) ?? 0, divisionAfter: num(o.divisionAfter) ?? db, pointsAfter: num(o.pointsAfter) ?? 0,
    delta, promoted: o.promoted === true, demoted: o.demoted === true,
  };
}

/** One raw `duos_match_history` row as the tab reads it; null when its record is unreadable. Pure (tested). */
export function asDuosGameRow(r: Record<string, unknown>): DuosGameRow | null {
  const record = parseDuosHistory(r.record);
  if (!record || typeof r.match_id !== 'string') return null;
  return {
    matchId: r.match_id,
    mode: r.mode === 'ranked_duos' ? 'ranked_duos' : 'versus_duos',
    startedAt: typeof r.started_at === 'string' ? r.started_at : record.startedAt ?? null,
    completedAt: typeof r.completed_at === 'string' ? r.completed_at : record.endedAt ?? null,
    endRound: num(r.end_round) ?? record.endRound,
    rank: parseRankChange(r.rank),
    record,
  };
}

/** The signed-in player's finished Duos games, newest first. `[]` with no backend or no user; null when the read failed
 *  or timed out (the tab offers nothing worse than its empty state). */
export async function fetchMyDuosGames(userId: string | null | undefined, limit = DUOS_ROWS): Promise<DuosGameRow[] | null> {
  const c = supabaseClient();
  if (!c || !userId) return [];
  try {
    await sessionReady();
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const q = c.from('duos_match_history').select('match_id, mode, started_at, completed_at, end_round, rank, record')
      .contains('players', [userId]).order('completed_at', { ascending: false }).limit(limit);
    const res = await Promise.race([Promise.resolve(q), timeout]);
    if (!res || res.error || !res.data) return null;
    return (res.data as unknown as Record<string, unknown>[]).map(asDuosGameRow).filter((x): x is DuosGameRow => x !== null);
  } catch {
    return null;
  }
}

/**
 * THE PUBLIC RANKED DUOS FEED (owner 2026-12-03: "ranked duos should definitely be captured and shown as ranked solos are";
 * R-DUOS-RECENT-FEED-01). Everyone's latest finished Ranked Duos games, newest first, through the SECURITY DEFINER read
 * `duos_recent_feed` (supabase/migrations/2026-12-19-duos-recent-feed.sql): the table itself stays readable only by the
 * players in each game. Versus Duos is never in it. `[]` with no backend; null when the read failed, timed out, or the
 * function is not on this backend yet (the tab then falls back to the player's own games, today's behaviour).
 */
export const DUOS_FEED_ROWS = 200;
export async function fetchRecentDuosGames(limit = DUOS_FEED_ROWS): Promise<DuosGameRow[] | null> {
  const c = supabaseClient();
  if (!c) return [];
  try {
    await sessionReady();
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const res = await Promise.race([Promise.resolve(c.rpc('duos_recent_feed', { p_limit: limit, p_offset: 0 })), timeout]); // rows: the RPC caps p_limit at 200 in SQL (DUOS_FEED_ROWS = 200), never more (R-NET-01)
    if (!res || res.error || !Array.isArray(res.data)) return null;
    return (res.data as unknown as Record<string, unknown>[]).map(asDuosGameRow).filter((x): x is DuosGameRow => x !== null && x.mode === 'ranked_duos');
  } catch {
    return null;
  }
}

/** What the Duos tab lists: everyone's Ranked Duos games, or (Mine, or the public feed unavailable) your own Duos games. */
export interface DuosFeed {
  rows: DuosGameRow[];
  /** True when these are the public feed; false = the viewer's own games (Mine, or the fallback). */
  everyone: boolean;
}

// ── the view (pure) ────────────────────────────────────────────────────────────────────────────────────────────────

export interface DuosGameView {
  myTeam: DuosHistoryTeam | null;
  me: DuosHistoryMember | null;
  mate: DuosHistoryMember | null;
  /** My team's placement (null = not placed: an abandoned game). */
  place: number | null;
  teamCount: number;
  /** True when the viewer was not in this game (the public feed): `myTeam` is then the FEATURED team, not yours, and the
   *  card names its players instead of saying "You". */
  spectator: boolean;
}

/** Find "you" (by user id) and your teammate. A game you were not in (the public Ranked Duos feed) features the people who
 *  played it: the best placed LIVE team (a Ranked Duos game has one, the team whose rating moved; the recorded teams are
 *  replays), or the winning team when no team is live. */
export function duosGameView(rec: DuosHistoryRecord, myId: string | null | undefined): DuosGameView {
  let myTeam: DuosHistoryTeam | null = null;
  let me: DuosHistoryMember | null = null;
  for (const t of rec.teams) {
    const m = myId ? t.members.find((x) => x.userId === myId) : undefined;
    if (m) { myTeam = t; me = m; break; }
  }
  const spectator = !myTeam;
  if (!myTeam) {
    const placeOf = (t: DuosHistoryTeam): number => t.placement ?? 0; // still standing ranks with the winner
    const live = rec.teams.filter((t) => t.kind === 'live').sort((a, b) => placeOf(a) - placeOf(b));
    myTeam = live[0] ?? [...rec.teams].sort((a, b) => placeOf(a) - placeOf(b))[0] ?? null;
    me = myTeam?.members[0] ?? null;
  }
  const mate = myTeam?.members.find((x) => x !== me) ?? null;
  return { myTeam, me, mate, place: myTeam?.placement ?? null, teamCount: rec.teams.length, spectator };
}

/** The heroes the featured team played (yours and your teammate's, or the featured team's in the public feed): what the
 *  Duos tab's hero filter matches. Distinct, so a game counts once per hero. */
export function duosHeroIds(row: DuosGameRow, myId: string | null | undefined): string[] {
  const v = duosGameView(row.record, myId);
  return [...new Set((v.myTeam?.members ?? []).map((m) => m.heroId).filter((id) => id !== ''))];
}

/**
 * THE DUOS SUMMARY BAR (owner 2026-12-03: "give duos recent games this same appearance with the top bar thing as well"):
 * the Ranked tab's bar over the shown Duos games, each read from its featured team's side (yours, or the team that played
 * it). Average TEAM placement; "Top 2", the good half of the table (2nd of 4 counts, a 2nd of 2 in Versus Duos is the
 * loss), the Duos equivalent of the lobby's Top 4; wins are 1st places; the most played hero over both teammates' heroes,
 * with the top tribe over both their boards; and every placed game's mark on a 1st to 4th chart. Pure.
 */
export function duosSummaryOf(rows: readonly DuosGameRow[], myId: string | null | undefined): GamesSummary {
  const heroN = new Map<string, number>();
  const tribeN = new Map<string, number>();
  const marks: PlaceMark[] = [];
  let good = 0;
  for (const r of [...rows].reverse()) {
    const v = duosGameView(r.record, myId);
    for (const id of new Set((v.myTeam?.members ?? []).map((m) => m.heroId).filter((id) => id !== ''))) heroN.set(id, (heroN.get(id) ?? 0) + 1);
    for (const m of v.myTeam?.members ?? []) countTribes(m.board?.minions, tribeN);
    if (v.place !== null && v.place > 0) {
      const band = duosBand(v.place, v.teamCount);
      if (band === 'won' || band === 'top4') good++;
      marks.push({ place: v.place, band });
    }
  }
  return {
    games: rows.length,
    avgPlace: marks.length ? marks.reduce((a, m) => a + m.place, 0) / marks.length : null,
    top: marks.length ? good / marks.length : null,
    topLabel: 'Top 2',
    wins: marks.filter((m) => m.place === 1).length,
    hero: topCount(heroN),
    tribe: topCount(tribeN),
    marks,
    scale: 4,
    cut: 2,
  };
}

/** The list row's title and subtitle. Yours: your team's name (or the mode), "Hero with Mate". Someone else's: the team's
 *  name, or the two players' names, and who played which hero. */
export function duosRowText(row: DuosGameRow, v: DuosGameView): { title: string; sub: string } {
  const hero = (m: DuosHistoryMember | null): string => (m?.heroId ? getHero(m.heroId).name : 'Unknown hero');
  // The team's identity first (owner 2026-12-03: "Duos needs to look like a well made mode"): yours reads "You and Lemon".
  const names = [v.spectator ? v.me?.name : 'You', v.mate?.name].filter((x): x is string => !!x).join(' and ');
  const heroes = v.mate ? `${hero(v.me)} and ${hero(v.mate)}` : hero(v.me);
  // A named team leads with its name and lists its players under it; an unnamed one leads with the players.
  if (v.myTeam?.name) return { title: v.myTeam.name, sub: names || heroes };
  return { title: names || duosModeLabel(row.mode), sub: heroes };
}

/** "1st of 4 teams". */
export function teamPlaceText(place: number | null, teams: number): string {
  if (place === null) return `${teams} teams`;
  const v = place % 100;
  const suf = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[place % 10] ?? 'th';
  return `${place}${suf} of ${teams} teams`;
}

/** A team placement's band: 1st won; the top half of the table (2nd of 4) a good finish; the rest a loss. A Ranked Duos
 *  2nd gains points (+34 / +11 / -11 / -34); a Versus Duos 2nd of 2 is the loss. */
export function duosBand(place: number | null, teams: number): GameBand {
  if (place === null || !(place > 0)) return 'none';
  if (place === 1) return 'won';
  return place <= Math.floor(teams / 2) ? 'top4' : 'lost';
}

export const duosModeLabel = (mode: DuosHistoryRecord['mode']): string => (mode === 'ranked_duos' ? 'Ranked Duos' : 'Versus Duos');

/** "Out on Round 5" / "Winner" / "Still in" for a team. */
export function teamFate(t: DuosHistoryTeam): string {
  if (t.placement === 1) return 'Winner';
  return t.outRound != null ? `Out on Round ${t.outRound}` : 'Still in';
}

/** The game's wall-clock length (hero select to the end), or null. */
export function duosLengthMs(row: Pick<DuosGameRow, 'startedAt' | 'completedAt'>): number | null {
  if (!row.startedAt || !row.completedAt) return null;
  const ms = Date.parse(row.completedAt) - Date.parse(row.startedAt);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}
