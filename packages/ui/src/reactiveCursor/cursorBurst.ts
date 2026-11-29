import type { Tribe } from '@game/core';
import { canPlayDefs, playDef } from '../fx/playDef';

/**
 * The Reactive Cursor's swap burst (owner 2026-11-28: "can we do a burst effect on the mouse when it swaps to a new
 * cursor?"): a one-shot effect at the click point when the cursor changes to a tribe's pointer. The look is the owner's
 * workbench effect `fx/defs/cursor-swap-burst.json` ("i saved a cursor swap burst effect"), re-coloured to the new
 * tribe's `--t-<tribe>` hue. Nothing runs between bursts but one passive mousemove listener that stores two numbers.
 */

/** The def's id (the playDef call below names it literally, as the FX call-site scans require). */
export const CURSOR_BURST_DEF = 'cursor-swap-burst';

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

/** `#rrggbb` mixed toward black (k < 0) or white (k > 0), as a 0xRRGGBB number. */
function shade(hex: string, k: number): number {
  const h = hex.replace('#', '');
  const mix = (c: number): number => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  const r = mix(parseInt(h.slice(0, 2), 16)), g = mix(parseInt(h.slice(2, 4), 16)), b = mix(parseInt(h.slice(4, 6), 16));
  return (r << 16) | (g << 8) | b;
}

/** The def's four palette stops (rim -> core) in one tribe's colour: the hue at the rim, fading to a white core, the
 *  same shape as the owner's authored orange-to-white palette. */
export function tribeBurstPalette(hex: string): number[] {
  return [shade(hex, -0.05), shade(hex, 0.3), shade(hex, 0.65), 0xffffff];
}

/** The tribe's shipped hue (the `--t-<tribe>` token on :root), or null when it cannot be read. */
function tribeHex(tribe: Tribe): string | null {
  if (typeof document === 'undefined') return null;
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--t-${tribe}`).trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : null;
}

/** Fire one burst for `tribe` at a SCREEN point (default: the last mouse position). Does nothing before the mouse has
 *  moved, or when effects cannot play. The FX layer is in screen space, so the point goes in raw (no stage convert). */
export function burstCursor(tribe: Tribe, at: { x: number; y: number } | null = mouse): boolean {
  if (!at || !canPlayDefs()) return false;
  const hex = tribeHex(tribe);
  const stop = playDef('cursor-swap-burst', { source: at, target: at, cursor: at }, {
    slot: 'over',
    ...(hex ? { recolor: tribeBurstPalette(hex) } : {}),
  });
  return stop != null;
}
