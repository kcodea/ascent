/**
 * OTHER GAMES' EVENT POP-UPS (owner 2026-12-03: "to have other players' games pop up with notifications when something
 * happens ... so that they can swap between them"; R-SPECTATE-POPUPS-01). While a live game is watched, a moment in
 * ANOTHER game (Final Two, Knockout, Triple, Big fight) may pop up as one small card with Watch. The rules, pure:
 *
 *   - the Settings decide (`popupWanted`): one switch per moment, all off by default (R-SPECTATE-POPUPS-02);
 *   - never the game I am watching, never a finished game;
 *   - ONE at a time; a moment arriving while one shows waits as the only pending one (the newest replaces an older
 *     pending one, never a queue that drips stale news);
 *   - at most one every `POPUP_GAP_MS`, and each shows for `POPUP_SHOW_MS` (Watch or the close takes it away sooner).
 *
 * Jump to Final 2s (R-SPECTATE-PREFS-01) is decided here too: a Final Two elsewhere switches at once instead of popping.
 */
import { create } from 'zustand';
import type { LiveGameRow } from './liveRemote';
import type { LiveEvent } from './liveRoom';
import { jumpFinal2Target } from './liveTheaterLogic';
import { popupWanted, type SpectatorPrefs } from './spectatorPrefs';

export const POPUP_SHOW_MS = 6000;
export const POPUP_GAP_MS = 8000;

export interface Popup { e: LiveEvent; row: LiveGameRow; shownAt: number }
export interface PopupQueue { current: Popup | null; pending: Popup | null; lastShownAt: number }
export const EMPTY_QUEUE: PopupQueue = { current: null, pending: null, lastShownAt: -Infinity };

/** What a new moment does: 'jump' (switch to it), 'pop' (queue it), or 'none'. Pure. */
export function decideMoment(
  e: LiveEvent, prefs: Pick<SpectatorPrefs, 'events' | 'jumpFinal2'>, watched: LiveGameRow | null, rows: readonly LiveGameRow[],
  friendGames: ReadonlySet<string> = new Set(),
): 'jump' | 'pop' | 'none' {
  if (e.gameId === watched?.game_id) return 'none';
  const row = rows.find((r) => r.game_id === e.gameId);
  if (!row || row.phase === 'end') return 'none';
  // A game starting pops up only when a friend plays it (their watch id, or a room's reference without its prefix).
  if (e.kind === 'friend' && !friendGames.has(e.gameId) && !friendGames.has(e.gameId.replace(/^(versus|duos):/, ''))) return 'none';
  if (e.kind === 'final2' && jumpFinal2Target(prefs.jumpFinal2, e.gameId, watched, rows)) return 'jump';
  return popupWanted(prefs, e.kind) ? 'pop' : 'none';
}

/** A moment to show: shown now when nothing is up and the gap has passed, else it waits (replacing an older wait). */
export function offer(q: PopupQueue, p: Popup, now: number): PopupQueue {
  if (!q.current && now - q.lastShownAt >= POPUP_GAP_MS) return { current: { ...p, shownAt: now }, pending: null, lastShownAt: now };
  return { ...q, pending: p };
}

/** The clock moved: the shown one leaves after `POPUP_SHOW_MS`; a waiting one comes up once the gap has passed. */
export function tick(q: PopupQueue, now: number): PopupQueue {
  let out = q;
  if (out.current && now - out.current.shownAt >= POPUP_SHOW_MS) out = { ...out, current: null };
  if (!out.current && out.pending && now - out.lastShownAt >= POPUP_GAP_MS) out = { current: { ...out.pending, shownAt: now }, pending: null, lastShownAt: now };
  return out;
}

/** The player closed it (or pressed Watch): gone, and a waiting one still respects the gap. */
export const dismiss = (q: PopupQueue): PopupQueue => ({ ...q, current: null });

export const useLivePopups = create<PopupQueue>(() => EMPTY_QUEUE);
