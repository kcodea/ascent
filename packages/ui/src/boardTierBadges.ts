/**
 * TIER MEDALLIONS ON BOARD MINIONS (owner 2026-12-02, R-TIER-BADGE-BOARD-02: "create a togglable setting for players to
 * turn on the tier medallions for their warband minions or off (like we have now)"). A player setting, saved on this
 * device. OFF by default, which is the board as it shipped (R-TIER-BADGE-BOARD-01: a board minion draws no medallion,
 * only its unpainted seat). ON, a minion on a board (your warband in the Shop, both sides in combat, and the end
 * screens) wears the same tier medallion as in the Shop, with its Tier 5+ aura. `Card.tsx` reads it.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'ascent.boardTierBadges';
const listeners = new Set<() => void>();
let on: boolean | null = null;

export function boardTierBadgesOn(): boolean {
  if (on === null) { try { on = localStorage.getItem(KEY) === '1'; } catch { on = false; } }
  return on;
}
export function setBoardTierBadgesOn(v: boolean): void {
  on = v;
  try { if (v) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* lasts this session */ }
  for (const l of listeners) l();
}
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useBoardTierBadgesOn = (): boolean => useSyncExternalStore(subscribe, boardTierBadgesOn, boardTierBadgesOn);
