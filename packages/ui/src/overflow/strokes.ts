/** The strokes the Overflow pictures share. Units: a card's frame is 190 wide; everything lies flat on the table. */
import { type FireBuf, K, R } from '../felFire/fireMesh';

export const CARD_W = 190, RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2;
export interface Pt { x: number; y: number }

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const eOut = (x: number): number => 1 - (1 - clamp(x)) ** 3;
export const eIn = (x: number): number => clamp(x) ** 3;
export const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export const glow = (e: FireBuf, x: number, y: number, r: number, heat: number, alpha: number, add = 0.6, ry = r): void => e.q(K.GLOW, x, y, r, ry, 0, heat, alpha, add);
export const halo = (e: FireBuf, T: Pt, r: number, heat: number, alpha: number): void => e.q(K.GLOW, T.x, T.y, RX * r * 1.25, RY * r * 1.25, 0, heat, alpha, 0.6);

/** A ring in the card's own shape, pushed out from under it. */
export function pulse(e: FireBuf, b: number, T: Pt, far: number, ms: number, alpha: number, w = 0.05): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.9, far, u);
  e.q(K.SHOCK, T.x, T.y, RX * r * 1.11, RY * r * 1.11, 0, 0.7, alpha * (1 - sst(0.35, 1, b / ms)), 0.4, 0.1, lerp(w * 1.5, w * 0.6, u), 0.3, b * 0.0002);
}

/** The point of a card's rim at angle `a`, `r` rims out. */
const ex = (T: Pt, a: number, r: number): number => T.x + Math.cos(a) * RX * r;
const ey = (T: Pt, a: number, r: number): number => T.y + Math.sin(a) * RY * r;

export function rimSparks(e: FireBuf, b: number, T: Pt, n: number, sd: number, far: number, alpha: number): void {
  if (b < 0) return;
  const m = Math.round(n * 0.75);
  for (let z = 0; z < m; z++) {
    const p = (b - 40 * R(z, sd + 4)) / (138 + 299 * R(z, sd + 1));
    if (p <= 0 || p >= 1) continue;
    const a = (((z + R(z, sd) * 1.6) / m) * 2 - 1) * PI, g = 0.35 + 0.9 * R(z, sd + 2), r = 1 + far * eOut(p) * g;
    e.q(K.SPARK, ex(T, a, r), ey(T, a, r), 52 * g * (1 - p) + 5, (1.6 + 2.4 * R(z, sd + 5)) * (1 - p * 0.5), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), 1 - p * 0.45, alpha * sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
}

export const LINE = new Float32Array(4 * 40), WIDE = new Float32Array(4 * 40), FADE = new Float32Array(2 * 40);
export const put = (to: Float32Array, i: number, x: number, y: number, w: number, u: number): void => { const o = i * 4; to[o] = x; to[o + 1] = y; to[o + 2] = w; to[o + 3] = u; };

/** Curling wisps thrown out from the rim. */
export function wisps(e: FireBuf, b: number, T: Pt, n: number, sd: number, far: number, alpha: number): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = b / (420 * (0.6 + 0.5 * R(z, sd)));
    if (p >= 1) continue;
    const a = (((z + 0.5 + (R(z, sd + 1) - 0.5) * 0.8) / n) * 2 - 1) * PI, cu = (z & 1 ? -1 : 1) * (0.3 + 0.45 * R(z, sd + 3)), rc = far * (0.7 + 0.75 * R(z, sd + 4));
    const h = eOut(Math.min(1, p * 1.15)), tl = h * eIO(clamp((p - 0.1) / 0.9));
    if (h - tl < 0.03) continue;
    for (let q = 0; q <= 14; q++) {
      const v = q / 14, s = lerp(tl, h, v), r = 0.9 + rc * s, k = a + cu * s * s;
      put(LINE, q, ex(T, k, r), ey(T, k, r), 13 * (1 - p * 0.55) * Math.sin(PI * (0.02 + 0.96 * v)) ** 0.8, v);
    }
    e.ribbon(K.THREAD, LINE, 15, 0.75 - 0.4 * p, alpha * (1 - sst(0.55, 1, p)), 0.25, R(z, sd + 5), 0.35, 0);
  }
}

/** Glowing dust drifting off the rim. */
export function motes(e: FireBuf, b: number, T: Pt, n: number, sd: number): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = (b - R(z, sd + 1) * 120) / (620 * (0.5 + 0.5 * R(z, sd)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, sd + 2) * TAU, r0 = 0.95 + 0.1 * R(z, sd + 3), r = 70 * eOut(p) * (0.4 + 0.8 * R(z, sd + 4)), s = (2 + 2.4 * R(z, sd + 5)) * (1 - p * 0.5);
    const x = ex(T, a, r0) + Math.cos(a) * r, y = ey(T, a, r0) + Math.sin(a) * r;
    glow(e, x, y, s * 3.4, 0.55, 0.5 * (1 - p), 1);
    glow(e, x, y, s * 1.5, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5);
  }
}
