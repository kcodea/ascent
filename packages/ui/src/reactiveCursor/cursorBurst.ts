import type { Tribe } from '@game/core';
import { pointToStage, stageHost } from '../stage';
import './cursorBurst.css';

/**
 * The Reactive Cursor's swap burst (owner 2026-11-28: "can we do a burst effect on the mouse when it swaps to a new
 * cursor?"): a one-shot ring + spark spray in the new tribe's colour, centred on the click point, when the cursor
 * changes to a tribe's pointer. Plain DOM + CSS keyframes on transform/opacity only (compositor work, no repaint per
 * frame), appended to the stage and removed when it ends. Nothing runs between bursts but one passive mousemove
 * listener that stores two numbers.
 */

const SPARKS = 10;
const LIFE_MS = 650;

let mouse: { x: number; y: number } | null = null;
let listening = false;

/** Start remembering where the mouse is (idempotent). Mouse only: a touch has no cursor to burst from. */
export function trackCursorPosition(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
    },
    { passive: true },
  );
}

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fire one burst in `tribe`'s colour at the last mouse position. Does nothing before the mouse has moved. */
export function burstCursor(tribe: Tribe, at: { x: number; y: number } | null = mouse): HTMLElement | null {
  if (!at || typeof document === 'undefined' || reducedMotion()) return null;
  const p = pointToStage(at.x, at.y);
  const el = document.createElement('div');
  el.className = 'cursor-burst';
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${p.x}px`;
  el.style.top = `${p.y}px`;
  el.style.setProperty('--burst-c', `var(--t-${tribe})`);
  const ring = document.createElement('i');
  ring.className = 'cb-ring';
  el.appendChild(ring);
  for (let i = 0; i < SPARKS; i++) {
    const s = document.createElement('i');
    s.className = 'cb-spark';
    // Evenly spread, every other spark a little shorter, so the spray reads as a burst rather than a clock face.
    s.style.setProperty('--a', `${(360 / SPARKS) * i + 18}deg`);
    s.style.setProperty('--d', `${i % 2 ? 22 : 30}px`);
    el.appendChild(s);
  }
  stageHost().appendChild(el);
  window.setTimeout(() => el.remove(), LIFE_MS + 50);
  return el;
}
