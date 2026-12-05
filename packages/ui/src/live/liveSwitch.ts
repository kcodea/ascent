/**
 * SWITCHING THE WATCHED GAME (owner 2026-12-03: "so that they can swap between them"; R-SPECTATE-SWITCH-01). The rail's
 * tiles, Prev / Next, the number keys, a pop-up's Watch, Auto-follow and Jump to Final 2s all come here, and go through
 * the ONE watch path (`watchGame`, the same as Live Games and a friend's Watch). Leaving the old game and joining the new
 * one is that path's own business: the old game's socket closes (its watch record simply never reaches an end, so it
 * pays nothing), the new game opens its own record from zero (R-LIVE-CF-XP-01).
 *
 * THE SWAP VEIL: between the two games the screen would show the Live Games list for a moment (leaving restores it).
 * A veil (the theater's, `LiveSwitchVeil`) fades in over everything first and out once the new game's first frame is on
 * screen, naming the game being joined. Opacity only, one-shot.
 */
import { create } from 'zustand';
import { watchGame } from '../friends/friendsGo';
import { useSpectate } from '../versus/spectate';
import type { LiveGameRow } from './liveRemote';
import { liveWatchTargetOf } from './liveTargets';
import { useLiveWatch } from './liveWatch';

export const SWITCH_TIMEOUT_MS = 12_000;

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
  timer = setTimeout(done, SWITCH_TIMEOUT_MS);
  const room = liveWatchTargetOf(r.game_id).kind === 'room';
  const ok = await go(r).catch(() => false);
  if (!ok || room) { done(); return ok; }
  if (showing(r.game_id)) { done(); return true; }
  // The veil lifts on the new game's first frame.
  const check = (): void => { if (showing(r.game_id)) done(); };
  const a = useSpectate.subscribe(check);
  const b = useLiveWatch.subscribe(check);
  unsub = () => { a(); b(); };
  return true;
}

/** Tests: forget a switch in flight. */
export function resetLiveSwitchForTests(): void { done(); }
