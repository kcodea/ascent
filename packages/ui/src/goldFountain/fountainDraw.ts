/**
 * THE GOLD COUNTER'S FOUNTAIN, the picture (R-FX-GOLD-FOUNTAIN-01). Owner 2026-12-29: *"some coins should fall with gravity"*, and his pick
 * off the sketch page: *"A (Fountain), Counter gold, coin size 100%, how many 110%, height 80%, gravity 120%, speed 100%"*.
 *
 * Coins leap up from BEHIND the Gold counter, tumble, and rain down in FRONT of it past the bottom of the screen. The counter dips and
 * springs. A pure function of time (ms from the sale). Units: the counter is 113 wide, its middle is 0, 0.
 */
import { type FireBuf, type Fuel, K } from '../felFire/fireMesh';
import { glow, lerp, seg } from '../overflow/strokes';

/** The owner's dials, off the sketch page's sliders. */
export const FOUNTAIN = { size: 0.8, amount: 1.1, height: 0.8, gravity: 1.2 } as const;
/** Half the counter's width in this file's units. */
export const COUNTER_R = 56.5;
export const FOUNTAIN_FUEL: Fuel = { ramp: ['#4f2a04', '#c98a1c', '#ffc53a', '#ffe9a0', '#ffffff'], dark: 'vec3(.05, .025, .03)' };

/** Units a second, each second. */
const PULL = 2600 * FOUNTAIN.gravity, JUMP = Math.sqrt(FOUNTAIN.height), PI = Math.PI;
/** The turning coin's pictures: half a turn, which is the whole turn since both faces are the same. */
export const FRAMES = 40;
/** The most coins one play throws. */
export const FOUNTAIN_MAX = 48;
/** The angle at which the face catches the light. */
const BRIGHT = 2.67;

/** 0..1, the sketch page's own numbers, so the first play is the one he picked. */
const rnd = (i: number, s: number): number => { const v = Math.sin(i * 127.1 + s * 311.7 + 7.3) * 43758.5453; return v - Math.floor(v); };

/** 17 for the usual 1 Gold, 24 for a boosted sale's 3. */
export const fountainCoins = (gold: number): number => Math.min(FOUNTAIN_MAX, Math.round(lerp(15, 44, Math.min(1, Math.max(0, (gold - 1) / 9))) * FOUNTAIN.amount));

export interface Coin { t0: number; x: number; y: number; vx: number; vy: number; th: number; turn: number; rot: number; spin: number; r: number; glints: boolean }
/** One sale's coins. `seed`: a different spray for the next one. */
export function throwCoins(gold: number, seed = 0): Coin[] {
  const n = fountainCoins(gold), q = seed * 13;
  return Array.from({ length: n }, (_, i) => {
    const d = i % 2 ? 1 : -1, R = (s: number): number => rnd(i, s + q);
    return {
      t0: 60 + 170 * (i / n), x: d * 26 * R(2), y: -24, vx: d * (95 + 290 * R(3)), vy: -(690 + 420 * R(1)) * JUMP,
      th: R(4) * PI, turn: (9 + 13 * R(6)) * d, rot: (R(5) - 0.5) * 1.6, spin: (R(7) - 0.5) * 5, r: (11 + 9 * R(8)) * FOUNTAIN.size, glints: i % 3 === 0,
    };
  });
}

/** Where one coin is. `front`: it is on its way down, in front of the counter; going up it is behind. */
export interface CoinPose { x: number; y: number; r: number; rot: number; frame: number; front: boolean; glint: number }
export function coinAt(c: Coin, t: number, out: CoinPose): boolean {
  const b = (t - c.t0) / 1000;
  if (b < 0) return false;
  const th = c.th + c.turn * b, half = ((th % PI) + PI) % PI;
  out.x = c.x + c.vx * b; out.y = c.y + c.vy * b + 0.5 * PULL * b * b;
  out.r = c.r * (1 + 0.25 * seg(b, 0, 0.6)); out.rot = c.rot + c.spin * b;
  out.frame = Math.floor((half / PI) * FRAMES) % FRAMES; out.front = c.vy + PULL * b > 0;
  out.glint = c.glints ? Math.max(0, Math.cos(2 * (th - BRIGHT))) ** 26 : 0;
  return true;
}
/** When the last coin is `drop` units below the counter's middle (the bottom of the screen), in ms. */
export function fountainEnd(coins: readonly Coin[], drop: number): number {
  let end = 400;
  for (const c of coins) end = Math.max(end, c.t0 + (1000 * (-c.vy + Math.sqrt(Math.max(0, c.vy * c.vy + 2 * PULL * (drop + 30 - c.y))))) / PULL);
  return end;
}

/** The light: a swell behind the counter as they leave it, and sparks off its top edge. `x`, `y`: the counter's middle. */
export function drawLight(over: FireBuf, under: FireBuf, t: number, lite = false, x = 0, y = 0): void {
  glow(under, x, y - 30, 130, 0.5, 0.7 * seg(t, 0, 60) * (1 - seg(t, 60, 400)));
  const n = lite ? 8 : 16, b = (t - 70) / 1000;
  if (b <= 0) return;
  for (let k = 0; k < n; k++) {
    const u = b / (0.28 + 0.3 * rnd(k, 20));
    if (u >= 1) continue;
    const a = -PI / 2 + (rnd(k, 21) - 0.5) * 2.64, s = 420 * (0.4 + 0.8 * rnd(k, 22)), q = (3.4 + 5 * rnd(k, 23)) * (1 - 0.6 * u);
    glow(over, x + Math.cos(a) * s * b, y + Math.sin(a) * s * b - COUNTER_R + 0.25 * PULL * b * b, q, 0.75 + 0.25 * (k % 2), 1 - u * u);
  }
}
/** A coin's face catching the light. */
export const drawGlint = (over: FireBuf, p: CoinPose): void => { if (p.glint > 0.05) over.q(K.STAR, p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 1.5 * p.glint, p.r * 1.5 * p.glint, 0, 1, p.glint, 0.4); };

/** How big the counter is at `t`: it dips, then springs. */
export const FOUNTAIN_KICK_MS = 520;
export const fountainKick = (t: number): number => {
  const b = (t - 70) / 1000;
  return 1 - 0.08 * Math.sin(PI * seg(t, 0, 80)) + (b < 0 ? 0 : 0.15 * Math.exp(-b * 11) * Math.cos(b * 30)) * (1 - seg(t, 420, FOUNTAIN_KICK_MS));
};
/** …and the number on it, which pops with it. */
export const numberKick = (t: number): number => (t < 40 ? 1 : 1 + 0.32 * Math.exp(-(t - 40) * 0.011) * (1 - seg(t, 420, FOUNTAIN_KICK_MS)));
