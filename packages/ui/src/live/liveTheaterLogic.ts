/**
 * THE THEATER's logic (R-SPECTATE-THEATER-01, R-SPECTATE-LIVERAIL-01). Pure: the rail's tabs and their order, Prev / Next,
 * the number keys, the rail's width and the auto-switch decisions. No store, no clock of its own.
 */
import type { LiveGameRow } from './liveRemote';
import { byHeat, isFinalTwo, isRoomRow, type Featured } from './liveRoom';
import { DUOS_LIVE_PREFIX } from './liveTargets';

export type RailTab = 'hottest' | 'friends' | 'ranked' | 'duos';
export const RAIL_TABS: readonly { id: RailTab; label: string }[] = [
  { id: 'hottest', label: 'Hottest' },
  { id: 'friends', label: 'Friends' },
  { id: 'ranked', label: 'Ranked' },
  { id: 'duos', label: 'Duos' },
];

/** A Ranked Duos team or a Versus Duos match. */
export const isDuosRow = (r: LiveGameRow): boolean => r.game_id.startsWith(DUOS_LIVE_PREFIX) || r.mode === 'ranked_duos' || r.mode === 'duos';
/** A ranked lobby game (not Casual, Practice, a Versus match or a Duos team). */
export const isRankedRow = (r: LiveGameRow): boolean => !isRoomRow(r) && (r.mode == null || (r.mode as string) === 'ranked');

/**
 * One tab's games, in its order. Every tab is in the heat order (the featured logic's, so Prev / Next walk "hottest
 * first" everywhere); FRIENDS keeps the games my friends are playing (`friendGames`: their watch ids), RANKED the ranked
 * lobby games, DUOS the Duos ones. A finished game is left out.
 */
export function railRows(rows: readonly LiveGameRow[], tab: RailTab, friendGames: ReadonlySet<string>): LiveGameRow[] {
  const live = rows.filter((r) => r.phase !== 'end');
  const pick = tab === 'friends' ? live.filter((r) => friendGames.has(r.game_id) || friendGames.has(roomRef(r.game_id)))
    : tab === 'ranked' ? live.filter(isRankedRow)
      : tab === 'duos' ? live.filter(isDuosRow)
        : live;
  return byHeat(pick);
}

/** A room row's reference without its prefix (`versus:cf:x` -> `cf:x`), how a friend's presence names it. */
const roomRef = (gameId: string): string => gameId.replace(/^(versus|duos):/, '');

/** Prev / Next: the game `step` places from the watched one in `order`, wrapping. The first (or last) when the watched
 *  game is not in the tab. Null when the tab is empty or holds only the watched game. */
export function stepGame(order: readonly LiveGameRow[], watchedId: string | null, step: 1 | -1): LiveGameRow | null {
  if (order.length === 0) return null;
  const i = watchedId ? order.findIndex((r) => r.game_id === watchedId) : -1;
  if (i < 0) return step === 1 ? order[0]! : order[order.length - 1]!;
  if (order.length === 1) return null;
  return order[(i + step + order.length) % order.length]!;
}

/** Number keys 1 to 9: the tile at that place in the tab, or null. */
export function gameAtKey(order: readonly LiveGameRow[], key: string): LiveGameRow | null {
  if (!/^[1-9]$/.test(key)) return null;
  return order[Number(key) - 1] ?? null;
}

/**
 * THE RAIL'S WIDTH, screen px, for a window of `w` x `h` screen px (R-SPECTATE-THEATER-02): the game lays out in the rest
 * at full height. Slim: sized with the window's height (its type is), at most 18% of the width, 240 to 460 px.
 */
export function theaterRailPx(w: number, h: number): number {
  return Math.round(Math.max(240, Math.min(460, w * 0.18, 340 * (h / 1080))));
}

/** Auto-follow: the directed game to switch to now, or null (already on it, nothing picked, or off). */
export function autoFollowTarget(on: boolean, picked: Featured | null, watchedId: string | null): string | null {
  if (!on || !picked || picked.gameId === watchedId) return null;
  return picked.gameId;
}

/** Jump to Final 2s: switch when ANOTHER game just reached its final two, unless the watched game is in one itself. */
export function jumpFinal2Target(on: boolean, eventGameId: string, watched: LiveGameRow | null, rows: readonly LiveGameRow[]): string | null {
  if (!on || eventGameId === watched?.game_id) return null;
  if (watched && isFinalTwo(watched)) return null;
  const r = rows.find((x) => x.game_id === eventGameId);
  return r && r.phase !== 'end' ? r.game_id : null;
}
