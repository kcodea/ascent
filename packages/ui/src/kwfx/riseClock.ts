/**
 * WHERE THE TWO SOULS OF THE STANDING RISE ARE RIGHT NOW (R-FX-RISE-GIVEN-01), so the two that arrive can take their places. The look is
 * one looping picture (`kwfx.ts`), and the browser runs ONE clock for it however many cards show it. No script can read that clock, but
 * it was measured (Chromium, 2026-12-22): it starts as the picture is first painted, keeps counting while no card shows it for a moment,
 * and starts over when it has been out of sight for some seconds. So it is enough to know when the look came and went.
 *
 * Between about 3 and 12 seconds out of sight it can go either way. A wrong guess, and a phone's still, cost nothing but the souls
 * fading out at one place of the rim while the look comes up at another.
 */
import type { RiseHue } from '../riseReturn/riseDraw';

/** The loop, ms: half a lap. `rise-bake.mjs` starts it at `start` (its first picture is also the still). `kwfx.test.ts` compares both. */
export const RISE_LOOP = { half: 6000, start: 1250, /** Out of sight for longer than this, it starts over. */ forgets: 3000 } as const;
/** How far the souls turn in a ms of real time. */
export const RISE_TURN = Math.PI / RISE_LOOP.half;
interface Clock { began: number; seen: number; on: boolean }
const clocks = new Map<RiseHue, Clock>();
const LOOK: Readonly<Record<RiseHue, string>> = { green: '.card:not(.risetint-blue):not(.risetint-red) .kwfx-rise', blue: '.risetint-blue .kwfx-rise', red: '.risetint-red .kwfx-rise' };

/** A colour of the look is on screen, or is not, as of `now`. */
export function noteRise(hue: RiseHue, on: boolean, now: number): void {
  const c = clocks.get(hue);
  if (!c) { if (on) clocks.set(hue, { began: now, seen: now, on }); return; }
  if (on && !c.on && now - c.seen > RISE_LOOP.forgets) c.began = now;
  if (on || c.on) c.seen = now;
  c.on = on;
}
/** The angle of one of the two souls (the other is half a lap on), about the card. If the look is not on screen, as it will be if it comes up now. */
export function riseLoopAngle(hue: RiseHue, now: number = performance.now()): number {
  const c = clocks.get(hue), runs = c && (c.on || now - c.seen <= RISE_LOOP.forgets);
  return (RISE_LOOP.start + (runs ? (now - c.began) % RISE_LOOP.half : 0)) * RISE_TURN;
}
let asked = false;
/** A card has put its look on or taken it off (`kwfx.ts` `useAuraLive`): look once, on the next frame, however many did. */
export function riseLookChanged(): void {
  if (asked || typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') return;
  asked = true;
  requestAnimationFrame((now) => {
    asked = false;
    for (const hue of ['green', 'blue', 'red'] as const) noteRise(hue, document.querySelector(LOOK[hue]) !== null, now);
  });
}
