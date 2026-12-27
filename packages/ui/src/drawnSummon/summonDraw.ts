/**
 * A MINION IS SUMMONED, the picture (R-FX-SUMMON-DRAWN-01, owner 2026-12-27: "For summoning, let's lock F."). "Drawn, then Smoke": two
 * thin lines of light draw the card's oval down both sides from the top and meet at the bottom; the minion is there; the line turns to
 * smoke, rolls outward off the rim and thins away. Pure functions of time (ms at 1x), in card units: a frame is `CARD_W` wide.
 */
import type { Home } from '../cardCarry';
import { type Fuel, type FireBuf, K, R, RAMP_STEP } from '../felFire/fireMesh';
import { smokeRingKind, smokeSheet } from '../felFire/smokeRing';
import { TRIBE_FUEL } from '../tribeBuff/tribeMesh';

export const SUMMON = {
  /** The minion starts to show, and is fully there. */
  show: 150, there: 180,
  /** Its own colours are back. */
  own: 330,
  smoke: 520,
  /** Nothing is left. */
  end: 700,
  /** The card is at rest. */
  settled: 480,
  /** Between two minions that arrive together: they overlap, they never wait for each other. */
  gap: 70,
} as const;
/** The kind number of the smoke ring in this fuel (its own picture). */
const RING = 18;
export const SUMMON_FUEL: Fuel = { ramp: TRIBE_FUEL.ramp, ramps: TRIBE_FUEL.ramps!, dark: TRIBE_FUEL.dark, smoky: true, own: smokeRingKind(RING) };
/** The most pictures one minion can need in one frame, so a layer is sized for a full board. */
export const SUMMON_PICTURES = 70;

const RX = 90, RY = 108, LINE_X = 81, LINE_Y = 102, TAU = Math.PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const sst = (a: number, b: number, t: number): number => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export interface SummonPose { alpha: number; s: number; /** How pale it still is, and which of its type's colours lights it. */ flash: number; tint: number }
/** The minion itself at `t`. */
export function summonPose(t: number): SummonPose {
  const b = t - SUMMON.there, alpha = sst(SUMMON.show, SUMMON.there + 5, t);
  return {
    alpha, s: b < 0 ? 0.97 : 1 + 0.05 * Math.exp(-b * 0.015) * Math.cos(b * 0.021),
    flash: 0.9 * alpha * Math.exp(-Math.max(0, b) * 0.013), tint: lerp(4, 2, sst(200, SUMMON.own, t)),
  };
}

const MOST = 50, pts = new Float32Array(MOST * 4);
/** A thin line of light along the oval from angle `a0` to `a1`, `r` times its size. */
function line(e: FireBuf, c: Home, a0: number, a1: number, r: number, alpha: number, seed: number): void {
  const span = Math.abs(a1 - a0);
  if (span < 0.03) return;
  const n = Math.min(MOST, Math.max(6, Math.ceil(span / 0.13)));
  for (let i = 0; i < n; i++) {
    const v = i / (n - 1), a = lerp(a0, a1, v), o = i * 4;
    pts[o] = c.x + Math.cos(a) * LINE_X * r; pts[o + 1] = c.y + Math.sin(a) * LINE_Y * r; pts[o + 2] = 10; pts[o + 3] = v;
  }
  e.ribbon(K.THREAD, pts, n, 0.85, alpha, 0.25, seed, 0.35, 0);
}
const glow = (e: FireBuf, x: number, y: number, w: number, h: number, heat: number, alpha: number, add: number, seed: number): void => e.q(K.GLOW, x, y, w, h, 0, heat, alpha, add, seed);

/** Everything but the minion. `one`, `two`: the colour sets of its types (the same twice for one type); `i`: varies the smoke. */
export function drawSummon(e: FireBuf, c: Home, t: number, one: number, two: number, i: number, lite: boolean): void {
  if (t <= 0 || t >= SUMMON.end) return;
  const A = one * RAMP_STEP, B = two * RAMP_STEP, b = t - SUMMON.there, top = -Math.PI / 2;
  e.on(c);
  if (b < 0) {
    const g = eIO(clamp(t / SUMMON.there));
    glow(e, c.x, c.y, RX * 1.4375, RY * 1.4375, 0.4, 0.35 * g, 0.6, A);
    for (const s of [-1, 1]) {
      const a = top + s * g * Math.PI, set = s < 0 ? A : B, x = c.x + Math.cos(a) * LINE_X * 1.03, y = c.y + Math.sin(a) * LINE_Y * 1.03;
      line(e, c, top, a, 1.03, 1, set + 0.2);
      glow(e, x, y, 30, 30, 0.7, 0.8, 0.7, set);
      glow(e, x, y, 10, 10, 1, 1, 0.4, set);
    }
  } else {
    const r = lerp(1.03, 1.12, eOut(clamp(b / 160))), left = 1 - sst(20, 170, b), p = b / SUMMON.smoke;
    line(e, c, top - Math.PI, top, r, left, A + 0.2);
    line(e, c, top, top + Math.PI, r, left, B + 0.2);
    if (p < 1) {
      const f = lerp(0.42, 0.78, eOut(p)), alpha = sst(0, 0.06, p) * (1 - sst(0.28, 1, p)), w = RX * 1.95, h = RY * 1.95, sd = (i % 7) * 0.13;
      smokeSheet(e, RING, c.x, c.y, w, h, 0.62 - 0.12 * p, alpha, 0.25, A + 0.21 + sd, f, lerp(0.09, 0.19, p), 0.85 * sst(0.1, 1, p));
      if (!lite || one !== two) smokeSheet(e, RING, c.x, c.y, w, h, 0.52, alpha * 0.5, 0.12, B + 0.68 + sd, f * 0.88, lerp(0.1, 0.22, p), 0.3 + 0.7 * p);
    }
    glow(e, c.x, c.y, RX * 1.75, RY * 1.75, 0.5, 0.5 * Math.exp(-b * 0.009) * (1 - sst(300, 500, b)), 0.6, A);
    for (let z = 0; z < 4; z++) {
      const sd = 95 + i, q = (b - R(z, sd + 1) * 120) / (420 * (0.5 + 0.5 * R(z, sd)));
      if (q <= 0 || q >= 1) continue;
      const a = R(z, sd + 2) * TAU, k = 0.95 + 0.1 * R(z, sd + 3), far = 40 * eOut(q) * (0.4 + 0.8 * R(z, sd + 4)), s = 0.75 * (2 + 2.4 * R(z, sd + 5)) * (1 - q * 0.5);
      const x = c.x + Math.cos(a) * (RX * k + far), y = c.y + Math.sin(a) * (RY * k + far), set = z % 2 ? B : A;
      glow(e, x, y, s * 3.4, s * 3.4, 0.55, 0.5 * (1 - q), 1, set + z);
      glow(e, x, y, s * 1.5, s * 1.5, 0.97 - q * 0.3, 1 - sst(0.5, 1, q), 0.5, set + z);
    }
  }
  e.free();
}
