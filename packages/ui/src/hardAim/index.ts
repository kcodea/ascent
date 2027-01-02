/**
 * The hard light targeting pointers, from the outside (owner 2027-01-01, R-AIM-POINTER-01). `pixiFx.setAimLine` and
 * `clearAimLine` stay the one way in for every aim; they hand it here when this machine can draw it, and keep the authored
 * Pixi line when it cannot (no WebGL 2, no graphics card, phones and tablets, a fault).
 */
import { LITE_ART } from '../phoneArt';
import type { AimEngine } from './engine';
import { lookOf } from './looks';

type Pt = { x: number; y: number };
let engine: AimEngine | null = null;
let starting: Promise<void> | null = null;

/** `?aim=soft` draws it without a graphics card (cloud checks); `?aim=off` keeps the plain line. */
const flag = (): string | null => { try { return new URLSearchParams(location.search).get('aim'); } catch { return null; } };

/** Build it behind the boot splash. Never rejects: a machine that cannot run it keeps the plain line. */
export function warmHardAim(): Promise<void> {
  return (starting ??= (async () => {
    if (typeof document === 'undefined' || LITE_ART || flag() === 'off') return;
    try {
      const { AimEngine: Engine } = await import('./engine');
      const e = new Engine(flag() === 'soft');
      for (let i = 0; i < 400 && !e.linked(); i++) await new Promise((r) => { setTimeout(r, 10); });
      e.warm(); engine = e;
      document.documentElement.dataset['hardAim'] = ''; // the ring replaces the targeted card's old outline glow (hardAim.css)
    } catch { /* the plain line */ }
  })());
}
const live = (): AimEngine | null => {
  if (engine?.dead) { engine = null; delete document.documentElement.dataset['hardAim']; }
  return engine;
};
export const hardAimReady = (): boolean => live() !== null;
/** Draw the pointer from `from` to `to` (screen px). `reach`: ms a new one takes to grow out to the pointer. False when the caller must draw the plain line itself. */
export function setHardAim(from: Pt, to: Pt, defId: string, reach = 0): boolean { const e = live(); if (!e) return false; e.set(from, to, lookOf(defId), reach); return true; }
export function clearHardAim(): void { live()?.clear(); }
/** The aim was played: call BEFORE the aim is cleared. `center` is the middle of the target, where the hit lands. */
export function fireHardAim(center: Pt): void { live()?.fire(center); }
/** Play something on the card `uid` and send the pointer into it, unless the game refused (`run` came back the same). The card
 *  is measured before `play`, which may take it off the board. */
export function playAimed(uid: string | undefined, run: () => unknown, play: () => void): void {
  const r = uid && live() ? document.querySelector<HTMLElement>(`:is([data-zone="warband"], [data-zone="tavern"]) .card[data-uid="${CSS.escape(uid)}"] .archbox`)?.getBoundingClientRect() : undefined;
  const before = run(); play();
  if (r && run() !== before) fireHardAim({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
}
export function attachAimRing(canvas: HTMLCanvasElement): (() => void) | undefined { return live()?.attachRing(canvas); }
