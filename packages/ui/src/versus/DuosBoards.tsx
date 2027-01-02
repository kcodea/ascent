/**
 * RANKED DUOS boards (owner design 2026-10-26, Q5; phase 3): the rating belongs to the PAIR, so the Leaderboard's Duos
 * tab lists TEAMS (name, both players, medal + bar, games) and the Career shows a player's teams. Same row chrome as the
 * solo Leaderboard (`.lb-trow`, `LbMedallion`, `RankBar`); one capped read each (R-NET-01), cached across opens.
 */
import { compareRank, defaultTeamName } from '@game/sim';
import { displayHandle } from '../store';
import { versusRemote, type DuosLeaderboardRow, type DuosPlayerCard, type DuosTeamOfRow } from './versusRemote';

export const DUOS_ROWS = 25;
export const DUOS_RANKINGS_KEY = 'rankings:duos';
export const loadDuosRankings = (): Promise<DuosLeaderboardRow[]> => versusRemote.duosLeaderboard(DUOS_ROWS, 0).catch(() => []);

export const handleOf = (p: DuosPlayerCard | null): string => (p ? displayHandle(p.name ?? 'Player', p.discriminator, p.userId) : 'Player');
/** The team's shown name: its own, or "Name1 & Name2" (computed, never stored). */
export const duosTeamLabel = (name: string | null, a: DuosPlayerCard | null, b: DuosPlayerCard | null): string =>
  name ?? defaultTeamName(a?.name ?? 'Player', b?.name ?? 'Player');


/** The Career's teams, best rank first (division, then points; more games breaks a tie, then the team id so the order
 *  never flickers between reads). */
export function sortDuosTeams(rows: readonly DuosTeamOfRow[]): DuosTeamOfRow[] {
  return [...rows].sort((a, b) =>
    compareRank({ divisionIndex: b.division, points: b.points }, { divisionIndex: a.division, points: a.points })
    || b.games - a.games || (a.teamId < b.teamId ? -1 : a.teamId > b.teamId ? 1 : 0));
}

