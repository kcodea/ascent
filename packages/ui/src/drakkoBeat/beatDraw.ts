/**
 * DRAKKO'S SECOND BEAT (R-DRAKKO-BEAT-01, owner 2026-12-19): the picture alone, as a pure function of `b` (ms at 1x since his
 * heart first beat). Nothing here knows about the game, the screen or the clock. Units: a card's frame is 190 wide.
 *
 * Light on purpose, it can go off many times in a few seconds: nothing crosses the table and the board never darkens. What lies
 * on the table is drawn here, under the cards; the part of his aura on top of his own art is `auraMesh.ts`, from `auraAt`.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { BEAT } from './beatTiming';

const RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const punch = (b: number, a: number): number => (b < 0 ? 1 : 1 - a * Math.exp(-b * 0.0115) * Math.cos(b * 0.021));

/** Where a card lies (its centre) and how big it is drawn, 1 = its usual size. */
export interface Spot { x: number; y: number; k: number }

/** His own card: two thumps, the second bigger. Both push OUT. */
export const drakkoScale = (b: number): number => punch(b, -0.06) * punch(b - BEAT.second, -0.09);
export const THUMP_MS = 560;

/** One oval ring running out from him. */
interface Ring { r: number; line: number; trail: number; alpha: number; flow: number }
/** His aura at `b`: the glow, the flush on his card, and a ring for each of the two beats. */
export interface Aura { glow: number; flush: number; a: Ring; b: Ring }
const ring = (): Ring => ({ r: 1, line: 0.05, trail: 0.12, alpha: 0, flow: 0 });
export const newAura = (): Aura => ({ glow: 0, flush: 0, a: ring(), b: ring() });
function run(q: Ring, b: number, far: number, ms: number, alpha: number, w: number, trail: number): void {
  const u = b / ms;
  q.alpha = b < 0 || u > 1 ? 0 : alpha * (1 - sst(0.35, 1, u));
  q.r = lerp(0.35, far, eOut(clamp(u)));
  q.line = lerp(w * 1.5, w * 0.6, clamp(u));
  q.trail = trail;
  q.flow = b * 0.0002;
}
export function auraAt(b: number, out: Aura): Aura {
  const z = b - BEAT.second, late = z > 0 ? 1 : 0;
  out.glow = b < 0 ? 0 : 0.16 * Math.exp(-b * 0.007) + 0.18 * late * Math.exp(-z * 0.008);
  out.flush = b < 0 ? 0 : 0.06 * Math.exp(-b * 0.012) + 0.14 * late * Math.exp(-z * 0.016);
  run(out.a, b, 1.24, 250, 0.6, 0.05, 0.12);
  run(out.b, z, 1.38, 320, 0.85, 0.055, 0.16);
  return out;
}

const pts = new Float32Array(4 * 40), fade = new Float32Array(2 * 40);
const put = (i: number, x: number, y: number, w: number, v: number, alpha = 1, heat = 1): void => {
  const o = i * 4;
  pts[o] = x; pts[o + 1] = y; pts[o + 2] = w; pts[o + 3] = v; fade[i * 2] = heat; fade[i * 2 + 1] = alpha;
};
const halo = (e: FireBuf, T: Spot, r: number, heat: number, alpha: number): void => e.q(K.GLOW, T.x, T.y, RX * r * T.k * 1.25, RY * r * T.k * 1.25, 0, heat, alpha, 0.6);

/** One small breath of smoke off the whole rim of his card, curling as it goes. */
function breathe(e: FireBuf, b: number, T: Spot): void {
  const n = 5, sd = 29, far = 0.3, life = 420, alpha = 0.5, heat = 0.55;
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = (b - 70 * R(z, sd + 1)) / (life * (0.75 + 0.4 * R(z, sd)));
    if (p <= 0 || p >= 1) continue;
    const a = ((z + 0.6 * R(z, sd + 2)) / n) * TAU, curl = (z & 1 ? -1 : 1) * (0.45 + 0.5 * R(z, sd + 3));
    const head = eOut(Math.min(1, p * 1.2)), tail = eIO(clamp((p - 0.18) / 0.82));
    if (head - tail < 0.03) continue;
    for (let q = 0; q <= 18; q++) {
      const v = q / 18, s = lerp(tail, head, v), r = 0.93 + far * (0.7 + 0.6 * R(z, sd + 4)) * s;
      const g = a + curl * s * s * 1.2 + 0.12 * Math.sin(s * 6 + z + b * 0.006);
      put(q, T.x + Math.cos(g) * RX * r * T.k, T.y + Math.sin(g) * RY * r * T.k, 20 * (0.35 + 0.8 * s) * Math.sin(PI * (0.04 + 0.92 * v)) ** 0.7, v, Math.sin(PI * (0.03 + 0.94 * v)), 1.1 - 0.5 * s);
    }
    e.ribbon(K.WISP, pts, 19, heat, alpha * sst(0, 0.12, p) * (1 - sst(0.5, 1, p)), 0.2, R(z, sd + 5), 7, b * 0.0011, fade);
  }
  for (let k = 0; k < n; k++) {
    const p = (b - 14 * k) / life;
    if (p <= 0 || p >= 1) continue;
    const a = (k / n) * TAU + 0.6 * p + sd, r = 0.96 + 0.36 * eOut(p), s = 46 + 40 * p;
    e.q(K.PUFF, T.x + Math.cos(a) * RX * r * T.k, T.y + Math.sin(a) * RY * r * T.k, s, s, R(k, sd + 6) * 6, heat * 0.8, 0.42 * alpha * Math.sin(PI * Math.sqrt(p)), 0.1, k + sd, 0.12 + p * 0.5, 1, b * 0.0004);
  }
}

/** The thin ring that closes on the minion whose Shout goes off again, wherever that minion is now. `moving`: it is in the middle
 *  of a move, so the ring stays on it a little longer. */
function close(e: FireBuf, b: number, C: Spot, moving: boolean): void {
  const z = b - BEAT.payout;
  if (b <= BEAT.close || z >= BEAT.payout) return;
  const g = seg(b, BEAT.close, BEAT.payout), r = lerp(1.55, 1.03, eIO(g));
  const alpha = (moving ? 0.8 : 0.6) * sst(BEAT.close, BEAT.close + 65, b) * (1 - (moving ? sst(190, 330, z) : sst(0, 130, z)));
  if (alpha <= 0.004) return;
  for (let k = 0; k < 2; k++) {
    for (let q = 0; q <= 34; q++) {
      const v = q / 34, a = k * PI + b * 0.0042 + v * PI * 1.18, o = (r + 0.05 * Math.sin(v * 7 + b * 0.008 + k)) * C.k;
      put(q, C.x + Math.cos(a) * RX * o, C.y + Math.sin(a) * RY * o, 26 * (1 - 0.35 * g) * Math.sin(PI * (0.03 + 0.94 * v)) ** 0.5, v);
    }
    e.ribbon(K.WISP, pts, 35, 0.68, 0.95 * alpha, 0.25, 0.3 + k * 0.4, 11, b * 0.0012);
  }
  const k = lerp(1.3, 1.04, g) * 1.11 * C.k;
  e.q(K.SHOCK, C.x, C.y, RX * k, RY * k, 0, 0.62, 0.85 * alpha * g, 0.4, 0.3, 0.04, 0.12, b * 0.0004);
  halo(e, C, 1.5, 0.35, 0.5 * alpha);
}

/** Everything that lies on the table: his aura past the edge of his card, the breath of smoke, and the closing ring. */
export function drawBeat(e: FireBuf, b: number, S: Spot, aura: Aura, C: Spot | null, moving: boolean): void {
  halo(e, S, 1.45, 0.35, aura.glow);
  for (const q of [aura.a, aura.b]) if (q.alpha > 0.004) e.q(K.SHOCK, S.x, S.y, RX * q.r * 1.11 * S.k, RY * q.r * 1.11 * S.k, 0, 0.7, q.alpha, 0.4, 0.1, q.line, q.trail, q.flow);
  breathe(e, b - BEAT.second, S);
  if (C) close(e, b, C, moving);
}
