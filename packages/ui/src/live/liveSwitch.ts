/**
 * SWITCHING THE WATCHED GAME (owner 2026-12-03: "so that they can swap between them"; R-SPECTATE-SWITCH-01). The rail's
 * tiles, Prev / Next, the number keys, a pop-up's Watch, Auto-follow, Jump to Final 2s and a watched game's end with
 * Auto-follow on (R-SPECTATE-END-04, `setLiveEndHandoff` below) all come here, and go through
 * the ONE watch path (`watchGame`, the same as Live Games and a friend's Watch). Leaving the old game and joining the new
 * one is that path's own business: the old game's socket closes (its watch record simply never reaches an end, so it
 * pays nothing), the new game opens its own record from zero (R-LIVE-CF-XP-01).
 *
 * THE CUT (owner 2026-12-04, replacing the full-screen veil with its small round portrait: "the transition into the other
 * player's screen is kinda jarring ... can you clean that up so it feels more natural of a transition?"): between the two
 * games the game area would show the Live Games list for a moment (leaving restores it). The theater's `LiveSwitchCut`
 * covers the GAME AREA only, so the rail stays in view and its WATCHING marker moves to `to` at once: a navy panel sweeps
 * in from the rail's side carrying the incoming player's large faded hero art, name, hero and step, holds while `to` is
 * set (and at least `CUT_HOLD_MS` once in, so a fast load still reads as a cut), then sweeps off to the right once the
 * new game's first frame is on screen (or SWITCH_TIMEOUT_MS gives up). Transform / opacity only, one-shot; reduced
 * motion crossfades. This module owns only `to` and its lifetime; the motion is the theater's (liveTheater.css).
 */
import { create } from 'zustand';
import { watchGame } from '../friends/friendsGo';
import { useSpectate } from '../versus/spectate';
import type { LiveGameRow } from './liveRemote';
import { liveWatchTargetOf } from './liveTargets';
import { setLiveEndHandoff, useLiveWatch } from './liveWatch';
import { useLiveRoom } from './liveRoomStore';
import { watchNextOf } from './liveRoom';
import { useSpectatorPrefs } from './spectatorPrefs';

export const SWITCH_TIMEOUT_MS = 12_000;
let timeoutMs = SWITCH_TIMEOUT_MS;
/** Dev captures and tests: a longer give-up (null restores 12 s). */
export function setLiveSwitchTimeoutForTests(ms: number | null): void { timeoutMs = ms ?? SWITCH_TIMEOUT_MS; }

export const useLiveSwitch = create<{ to: LiveGameRow | null }>(() => ({ to: null }));

let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
function done(): void {
  unsub?.(); unsub = null;
  if (timer) { clearTimeout(timer); timer = null; }
  useLiveSwitch.setState({ to: null });
}

/** The watch path (tests replace it). */
let go: (r: LiveGameRow) => Promise<boolean> = (r) => watchGame(liveWatchTargetOf(r.game_id), r);
export function setLiveSwitchWatchForTests(fn: ((r: LiveGameRow) => Promise<boolean>) | null): void {
  go = fn ?? ((r) => watchGame(liveWatchTargetOf(r.game_id), r));
}

/** Is this game the one on screen now? */
const showing = (id: string): boolean => useSpectate.getState().active && useLiveWatch.getState().game?.game_id === id;

/**
 * Watch another game from the watch screen. Ignored while a switch is on its way or when it is the game on screen.
 * Resolves true once the new game is joined.
 */
export async function switchLiveGame(r: LiveGameRow): Promise<boolean> {
  if (useLiveSwitch.getState().to || useLiveWatch.getState().game?.game_id === r.game_id) return false;
  useLiveSwitch.setState({ to: r });
  timer = setTimeout(done, timeoutMs);
  const room = liveWatchTargetOf(r.game_id).kind === 'room';
  const ok = await go(r).catch(() => false);
  if (!ok || room) { done(); return ok; }
  if (showing(r.game_id)) { done(); return true; }
  // The cut sweeps off on the new game's first frame.
  const check = (): void => { if (showing(r.game_id)) done(); };
  const a = useSpectate.subscribe(check);
  const b = useLiveWatch.subscribe(check);
  unsub = () => { a(); b(); };
  return true;
}

/**
 * A WATCHED GAME'S END with Auto-follow on (R-SPECTATE-END-04): the next game (the auto-director's pick, never the game
 * that ended, never a full one; `watchNextOf`) through this same switch path, so the cut carries me there. Auto-follow
 * off, or no game to go to: none (the end lands on Live Games).
 */
setLiveEndHandoff({
  next: (endedId) => {
    const p = useSpectatorPrefs.getState();
    const room = useLiveRoom.getState();
    return p.autoFollow && room.rows ? watchNextOf(room.rows, room.featured, endedId, p.director) : null;
  },
  go: (r) => switchLiveGame(r),
});

/** Tests: forget a switch in flight. */
export function resetLiveSwitchForTests(): void { done(); }
