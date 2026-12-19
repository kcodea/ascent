/**
 * THE AETHER CUP's one read: `aether_cup_standings` (supabase/migrations/2026-12-12-aether-cup.sql). The server ranks,
 * bands and pays; this only fetches and parses. Shared through the social cache (`CUP_KEY`) by the Leaderboard's Cup
 * section and the Ranked tab's panel, so the two never disagree and one request serves both.
 *
 * `undefined` from `useCupStandings` = still loading; `null` = no backend, a failed read or a malformed answer.
 *
 * DEV SAMPLE (`localStorage['ascent.cupSample'] = '1'`, DEV builds only, like the party home's sample party): a fixed
 * sample week so the layout can be reviewed without a deployed server. A production build never reads the flag.
 */
import { DEFAULT_AETHER_CUP, TITLES, bandCutoffs, bandOfRank, competitionRanks, cupWeekAt, parseCupStandings, type CupStandings } from '@game/progression';
import { HEROES } from '@game/sim';
import { AVATAR_ART } from '../art';
import { supabaseClient } from '../remoteBoards';
import { loadSocial, useSocial } from '../socialCache';

export const CUP_KEY = 'aetherCup';
const ROWS = 100;
const TIMEOUT_MS = 6000;

const sampleOn = (): boolean => {
  if (!import.meta.env.DEV) return false;
  try { return localStorage.getItem('ascent.cupSample') === '1'; } catch { return false; }
};

export async function fetchCupStandings(): Promise<CupStandings | null> {
  if (sampleOn()) return sampleCupStandings(Date.now());
  const c = supabaseClient();
  if (!c) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS));
    const res = await Promise.race([Promise.resolve(c.rpc('aether_cup_standings', { p_week: null, p_limit: ROWS })), timeout]); // rows: the RPC returns at most p_limit (ROWS = 100) rows plus the caller's own
    if (!res || res.error) return null;
    return parseCupStandings(res.data);
  } catch {
    return null;
  }
}

export const loadCupStandings = (): Promise<CupStandings | null> => fetchCupStandings();
/** Ask again now (the offline panel's Retry). */
export const reloadCupStandings = (): void => { void loadSocial(CUP_KEY, loadCupStandings, { force: true }); };
/** The standings, cached across both surfaces; pass `on = false` to read nothing (a closed page). */
export const useCupStandings = (on = true): CupStandings | null | undefined =>
  useSocial<CupStandings | null>(on ? CUP_KEY : null, loadCupStandings);

/** A fixed, plausible week for DEV review: 412 players, you at 14 points. Deterministic. */
export function sampleCupStandings(now: number): CupStandings {
  // The sample always shows a running week (the plain weekly clock, no launch gate), so the review is never empty.
  const week = cupWeekAt(now, { ...DEFAULT_AETHER_CUP, opensAt: undefined });
  const names = ['Orangez', 'Arivas', 'LEMON', 'Kestrel', 'Mirewood', 'Quillon', 'Brasshand', 'Velka', 'Tamsin', 'Oduya', 'Pellmar', 'Rook', 'Siv', 'Halloran', 'Ysolde', 'Grimby', 'Nadia', 'Corvin', 'Wren', 'Thessaly'];
  const players = 412;
  let s = 7;
  const rnd = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 2 ** 32; };
  const pts = Array.from({ length: players }, (_, i) => Math.max(0, Math.round(31 * Math.exp(-i / 55) - rnd() * 2))).sort((a, b) => b - a);
  const ranks = competitionRanks(pts);
  const heroIds = HEROES.map((h) => h.id);
  // Every sample player has a chosen portrait and most wear a title, like real accounts (the read returns both).
  const portraits = AVATAR_ART.map((a) => a.id);
  const titleIds = Object.keys(TITLES);
  const rows = pts.slice(0, ROWS).map((p, i) => {
    const rank = ranks[i]!;
    return {
      rank, userId: `sample-${i}`, author: `${names[i % names.length]}${i >= names.length ? String(i) : ''}`, discriminator: '0001',
      avatar: portraits[(i * 11 + 3) % portraits.length] ?? null, favoriteHero: heroIds[(i * 7) % heroIds.length] ?? null,
      titleId: i % 4 === 3 ? null : titleIds[(i * 5 + 1) % titleIds.length] ?? null, points: p, games: Math.max(1, Math.round(p / 1.4) + (i % 4)),
      bandId: bandOfRank(rank, players)?.id ?? null,
    };
  });
  const meIdx = 36;
  const me = { rank: ranks[meIdx]!, points: pts[meIdx]!, games: 17, bandId: bandOfRank(ranks[meIdx]!, players)?.id ?? null };
  rows[meIdx] = { ...rows[meIdx]!, userId: 'sample-me', author: 'Claudebot1' };
  return {
    week, settled: false, players,
    bands: DEFAULT_AETHER_CUP.bands.map((b, i) => ({ ...b, cutoff: bandCutoffs(players)[i]! })),
    rows, me,
    lastWeek: { weekId: cupWeekAt(week.startsAt - 86_400_000, { ...DEFAULT_AETHER_CUP, opensAt: undefined }).weekId, rank: 22, points: 19, players: 388, bandId: 'top10', aether: 500 },
  };
}

/** The id the sample marks as yours (DEV only), so the board can highlight it like a real signed-in row. */
export const SAMPLE_ME_ID = 'sample-me';
