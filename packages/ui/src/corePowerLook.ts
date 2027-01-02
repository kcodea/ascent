/**
 * WHICH LOOK THE SHARD WEAVER'S POWER WEARS: a switch for dev builds only, while the owner picks one (2026-12-31: "I think the hero power should
 * maybe hold the valeus of various things"). 'number' wears the value that matters now; 'fan' opens every Shard kind on mouseover. The player
 * build always has 'today'. Remove with the pick.
 */
import { useSyncExternalStore } from 'react';

export type CoreLook = 'today' | 'number' | 'fan';
export interface CoreLookState { look: CoreLook; /** The row of Shards under the Core, in the Shop. */ row: boolean }
const KEY = 'ascent.dev.corePower', TODAY: CoreLookState = { look: 'today', row: true };
const LOOKS: readonly CoreLook[] = ['today', 'number', 'fan'];

function load(): CoreLookState {
  if (!import.meta.env.DEV) return TODAY;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<CoreLookState> | null;
    return { look: LOOKS.find((l) => l === v?.look) ?? 'number', row: v?.row !== false };
  } catch { return { look: 'number', row: true }; }
}
let now = import.meta.env.MODE === 'test' ? TODAY : load();
const heard = new Set<() => void>();
const wear = (): void => { if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-core-row-off', !now.row); };
wear();
export const coreLook = (): CoreLookState => now;
export function setCoreLook(to: Partial<CoreLookState>): void {
  now = { ...now, ...to };
  try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* it lasts for this page */ }
  wear();
  for (const f of [...heard]) f();
}
export const useCoreLook = (): CoreLookState => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, coreLook, coreLook);
