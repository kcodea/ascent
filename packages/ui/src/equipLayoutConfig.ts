/**
 * EQUIPMENT LAYOUT (Casey's ask 2026-12-30: "build tool hand and ring on a branch for me to test"). Which way the held
 * Equipment is laid out: today's one slot with its rail, the Tool hand (a small fan of cards you drag or press) or the
 * Ring (one satchel that opens a ring to flick into). A test switch: production always plays `slot` until one is picked.
 * Same shape as equipLookConfig.ts (dev-only localStorage).
 */
import { useSyncExternalStore } from 'react';

export const EQ_LAYOUTS = ['slot', 'hand', 'ring'] as const;
export type EqLayout = (typeof EQ_LAYOUTS)[number];
export const EQ_LAYOUT_LABELS: Record<EqLayout, string> = { slot: 'Slot', hand: 'Tool hand', ring: 'Ring' };

const LIVE = !!import.meta.env.DEV || !!import.meta.env.VITE_PERF_BENCH;
const DEFAULT: EqLayout = LIVE && import.meta.env.MODE !== 'test' ? 'hand' : 'slot';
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
