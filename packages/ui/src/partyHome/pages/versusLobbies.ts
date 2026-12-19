/**
 * THE LOBBY INSPECTOR, its pure half (owner pick 2026-12-04, "Concept C"; R-VERSUS-LOBBY-INSPECTOR-01). No DOM, no React:
 * how the room list groups (Friends, Open seats, In progress), who a listing says sits where, and what the preview's
 * buttons do. Every room call the page makes is the store's existing one (`joinRoom`, `takeSeat`, the Live Games watch).
 *
 * DEGRADES CLEANLY: `seats` and `hostUserId` came to the listing with the Worker of 2026-12-04. Against an older Worker
 * a room has neither: `lobbySeats` answers null (the page shows the host and "N of M seats"), the Friends group can only
 * match nobody (so it is hidden), and Join takes no particular seat (the room's own hand, as the old list did).
 */
import type { VersusGroupSeat } from '@game/sim';
import type { VersusRoomSeatSummary, VersusRoomSummary } from '../../versus/versusRemote';
import { roomModeOf, seatCap, seatTeams, type RoomFilter, type VersusRoomMode } from './versusPh';

export type LobbyGroupId = 'friends' | 'open' | 'live';
export interface LobbyGroup { id: LobbyGroupId; label: string; rooms: VersusRoomSummary[] }
const GROUP_LABEL: Record<LobbyGroupId, string> = { friends: 'Friends', open: 'Open seats', live: 'In progress' };

/** A room is running (or about to): it is watched, not joined. */
export const lobbyLive = (r: Pick<VersusRoomSummary, 'status'>): boolean => r.status !== 'open';

/** Seats still free (an open room only). */
export function lobbyFree(r: Pick<VersusRoomSummary, 'status' | 'players' | 'maxPlayers'>): number {
  return lobbyLive(r) ? 0 : Math.max(0, seatCap(r) - r.players);
}

/** Every account a listing names: the host's and the seated players'. Empty against an older Worker. */
export function lobbyAccounts(r: Pick<VersusRoomSummary, 'hostUserId' | 'seats'>): string[] {
  const ids = new Set<string>();
  if (r.hostUserId) ids.add(r.hostUserId);
  for (const s of r.seats ?? []) ids.add(s.userId);
  return [...ids];
}

/** A friend hosts or sits in the room. */
export const lobbyHasFriend = (r: Pick<VersusRoomSummary, 'hostUserId' | 'seats'>, isFriend: (userId: string) => boolean): boolean =>
  lobbyAccounts(r).some(isFriend);

/**
 * The list, grouped: Friends (a friend hosts or sits in it, open or running), Open seats (open rooms, the ones with a free
 * seat first), In progress (starting or running). Each group keeps the server's order (newest first) inside its own
 * order. An empty group is left out, so without the seat data the Friends group never shows.
 */
export function lobbyGroups(rooms: readonly VersusRoomSummary[], filter: RoomFilter, isFriend: (userId: string) => boolean): LobbyGroup[] {
  const shown = filter === 'all' ? rooms : rooms.filter((r) => roomModeOf(r.options) === filter);
  const byFree = (list: VersusRoomSummary[]): VersusRoomSummary[] =>
    list.map((r, i) => ({ r, i })).sort((a, b) => Number(lobbyFree(b.r) > 0) - Number(lobbyFree(a.r) > 0) || a.i - b.i).map((x) => x.r);
  const friends: VersusRoomSummary[] = [];
  const open: VersusRoomSummary[] = [];
  const live: VersusRoomSummary[] = [];
  for (const r of shown) (lobbyHasFriend(r, isFriend) ? friends : lobbyLive(r) ? live : open).push(r);
  const groups: LobbyGroup[] = [
    { id: 'friends', label: GROUP_LABEL.friends, rooms: byFree(friends) },
    { id: 'open', label: GROUP_LABEL.open, rooms: byFree(open) },
    { id: 'live', label: GROUP_LABEL.live, rooms: live },
  ];
  return groups.filter((g) => g.rooms.length > 0);
}

/** The header's count: lobbies listed and open seats across them. */
export function lobbyCounts(rooms: readonly VersusRoomSummary[]): { lobbies: number; seats: number } {
  return { lobbies: rooms.length, seats: rooms.reduce((n, r) => n + lobbyFree(r), 0) };
}

/** "9 lobbies, 6 open seats". */
export function lobbyCountText(rooms: readonly VersusRoomSummary[]): string {
  const { lobbies, seats } = lobbyCounts(rooms);
  return `${lobbies} ${lobbies === 1 ? 'lobby' : 'lobbies'}, ${seats} open ${seats === 1 ? 'seat' : 'seats'}`;
}

/** Who sits where, by the mode's seats (null = open), or null when the listing has no seat data (an older Worker). */
export function lobbySeats(r: Pick<VersusRoomSummary, 'seats' | 'options'>): Map<VersusGroupSeat, VersusRoomSeatSummary | null> | null {
  if (!r.seats) return null;
  const mode = roomModeOf(r.options);
  return new Map(seatTeams(mode).flat().map((s) => [s, r.seats!.find((x) => x.seat === s) ?? null] as const));
}

/** A seat's team number (1 or 2) in Duos; null in the other modes. */
export const lobbyTeamOf = (mode: VersusRoomMode, seat: VersusGroupSeat): number | null =>
  (mode !== 'duos' ? null : seat === 'p1' || seat === 'p2' ? 1 : 2);

/** What one open seat's Join reads: "Join Team 2" in Duos, "Join" elsewhere. */
export const joinSeatLabel = (mode: VersusRoomMode, seat: VersusGroupSeat | null): string => {
  const team = seat ? lobbyTeamOf(mode, seat) : null;
  return team ? `Join Team ${team}` : 'Join';
};

/**
 * The preview's main button. A running room: Watch (the Live Games path). An open room with a free seat: Join, taking the
 * first free seat when the listing says which (Duos names its team). An open, full room: Watch from the stands.
 */
export interface LobbyAction { kind: 'join' | 'watch_open' | 'watch_live'; label: string; seat: VersusGroupSeat | null }
export function lobbyAction(r: Pick<VersusRoomSummary, 'status' | 'players' | 'maxPlayers' | 'seats' | 'options'>): LobbyAction {
  if (lobbyLive(r)) return { kind: 'watch_live', label: 'Watch', seat: null };
  if (lobbyFree(r) === 0) return { kind: 'watch_open', label: 'Watch', seat: null };
  const seats = lobbySeats(r);
  const seat = seats ? [...seats].find(([, m]) => !m)?.[0] ?? null : null;
  return { kind: 'join', label: joinSeatLabel(roomModeOf(r.options), seat), seat };
}

/** The status tag: "1 seat left", "Full", "Starting" or "Live". */
export function lobbyStatusTag(r: Pick<VersusRoomSummary, 'status' | 'players' | 'maxPlayers'>): { text: string; tone: 'seats' | 'full' | 'live' } {
  if (r.status === 'sealed') return { text: 'Starting', tone: 'live' };
  if (lobbyLive(r)) return { text: 'Live', tone: 'live' };
  const free = lobbyFree(r);
  return free > 0 ? { text: `${free} ${free === 1 ? 'seat' : 'seats'} left`, tone: 'seats' } : { text: 'Full', tone: 'full' };
}

/**
 * The seat to take once inside (the joined room's own members, so it holds even when the listing had no seat data): the
 * wanted one while free, else a free seat on the same Duos team, else the first free seat; null when none is free.
 */
export function pickJoinSeat(mode: VersusRoomMode, members: readonly { role: string }[], wanted: VersusGroupSeat | null): VersusGroupSeat | null {
  const free = seatTeams(mode).flat().filter((s) => !members.some((m) => m.role === s));
  if (wanted && free.includes(wanted)) return wanted;
  const team = wanted ? lobbyTeamOf(mode, wanted) : null;
  return (team ? free.find((s) => lobbyTeamOf(mode, s) === team) : undefined) ?? free[0] ?? null;
}

/** The room Quick join picks: the first room with a free seat, friends' first (the list's own order). */
export function quickJoinPick(groups: readonly LobbyGroup[], skip: string | null = null): VersusRoomSummary | null {
  for (const g of groups) for (const r of g.rooms) if (r.id !== skip && lobbyFree(r) > 0) return r;
  return null;
}
