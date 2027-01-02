/**
 * EQUIPMENT LAYOUT, a test switch (Casey 2026-12-30: "try some new concepts for me to test", after the Tool hand and the Ring
 * did not feel right). `slot` is today's one slot with its picker. The others are drawn by EquipLayouts.tsx. The `worn` ones put each Equipment on
 * the minion that gives it (EquipWorn.tsx, Casey the same day: "how could it look if we did have it tied to the minion"). Production always
 * plays `slot` until one is picked. Same shape as equipLookConfig.ts (dev-only localStorage).
 */
import { useSyncExternalStore } from 'react';

export const EQ_LAYOUTS = ['slot', 'sockets', 'belt', 'minion', 'pickup', 'wornTop', 'wornCharm', 'wornTag', 'wornPress', 'wornEmblem', 'wornDrawer', 'drawers'] as const;
export type EqLayout = (typeof EQ_LAYOUTS)[number];
export const isWorn = (l: EqLayout): boolean => l.startsWith('worn');
export const EQ_LAYOUT_LABELS: Record<EqLayout, string> = {
  slot: 'Today', sockets: 'Sockets', belt: 'Belt', minion: 'Minion first', pickup: 'Pick up',
  wornTop: 'Badge', wornCharm: 'Charm', wornTag: 'Name tag', wornPress: 'Glowing minion', wornEmblem: 'Emblem', wornDrawer: 'Emblem + drawer', drawers: 'Drawers',
};

const LIVE = !!import.meta.env.DEV || !!import.meta.env.VITE_PERF_BENCH;
const DEFAULT: EqLayout = LIVE && import.meta.env.MODE !== 'test' ? 'wornDrawer' : 'slot';
const KEY = 'ascent.equipLayout';
const isLayout = (v: unknown): v is EqLayout => (EQ_LAYOUTS as readonly unknown[]).includes(v);

let layout: EqLayout = (() => {
  if (!LIVE || typeof localStorage === 'undefined') return DEFAULT;
  try { const v = localStorage.getItem(KEY); return isLayout(v) ? v : DEFAULT; } catch { return DEFAULT; }
})();
const listeners = new Set<() => void>();

export function setEquipLayout(v: EqLayout): void {
  layout = v;
  try { localStorage.setItem(KEY, v); } catch { /* ignore */ }
  listeners.forEach((l) => { l(); });
}
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useEquipLayout = (): EqLayout => useSyncExternalStore(subscribe, () => layout, () => layout);
