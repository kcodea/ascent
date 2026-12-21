/**
 * DAWNCLAW'S WRAPPED IN SOUND, the picture (R-DAWNCLAW-WRAP-01): pure functions of the play's clock (ms at 1x, 0 = the call
 * starts: the purple Echo skull bursting, a Sylus ring closing, or the card lighting up), drawn in the approved concept's units:
 * a minion frame `WRAP_CARD_W` wide. One call = three turquoise crescents rolling out of the beak to every neighbour it reaches
 * at once, curling round them and closing into rings on their edges; the rings tighten at `WRAP.hit` and both neighbours flash.
 * The spirit (or the living card) holds on, then fades into its own light. Nothing here darkens the board.
 */
import { type FireBuf, type Fuel, K, R } from '../felFire/fireMesh';
import { WRAP } from './wrapTiming';

/** The approved concept's turquoise. */
export const TEAL: Fuel = { ramp: ['#022c2c', '#0a9188', '#2ff0d2', '#b9fff3', '#ffffff'], dark: 'vec3(.01, .04, .045)', smoky: true };
export const WRAP_CARD_W = 190;
const RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2;
export interface Pt { x: number; y: number }

const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const edgeX = (T: Pt, a: number, r: number): number => T.x + Math.cos(a) * RX * r;
const edgeY = (T: Pt, a: number, r: number): number => T.y + Math.sin(a) * RY * r;

/** Where the waves leave, when facing `d` (-1 left, 1 right): the beak in the card's painting. */
const beakX = (S: Pt, d: number): number => S.x + d * 24;
const beakY = (S: Pt): number => S.y - 40;

/** Ribbon scratch: 49 points of four numbers. */
const N = 48;
const pts = new Float32Array((N + 1) * 4), wide = new Float32Array((N + 1) * 4);

/**
 * One call's waves to one neighbour `T`, from `S` (the caller), `t` ms after the call started. The part of a wave still inside the
 * caller's own place is drawn over it (`over`); past that it runs on the table, beneath the cards (`under`).
 */
export function drawWaves(over: FireBuf, under: FireBuf, t: number, S: Pt, T: Pt): void {
  if (t < WRAP.call || t > WRAP.hit + 70) return;
  const d = Math.sign(T.x - S.x) || 1, bx = beakX(S, d), by = beakY(S), a = Math.atan2(T.y - 10 - by, T.x - bx);
  for (let k = 0; k < 3; k++) {
    const s = WRAP.call + k * 36, u = seg(t, s, s + 150), w = eIO(seg(t, s + 78, s + 158));
    if (t < s) continue;
    const r = 10 + 150 * u, half = lerp(0.92, 0.9, u), off = 1.1 + 0.15 * (2 - k) - 0.06 * (2 - k) * sst(WRAP.hit - 60, WRAP.hit, t);
    const ph = 1 + 0.25 * Math.sin(t * 0.12 + k * 2) * w;
    for (let i = 0; i <= N; i++) {
      const v = i / N, q = a + lerp(-half, half, v), z = a + PI + (v - 0.5) * TAU * -1 * lerp(0.4, 1, w);
      const x = lerp(bx + Math.cos(q) * r, edgeX(T, z, off), w), y = lerp(by + Math.sin(q) * r, edgeY(T, z, off), w);
      const hw = lerp(12, 8, w) * lerp(Math.sin(PI * v) ** 0.75, 0.85, w) + 0.4, o = i * 4;
      pts[o] = x; pts[o + 1] = y; pts[o + 2] = hw; pts[o + 3] = v;
      wide[o] = x; wide[o + 1] = y; wide[o + 2] = hw * 3 * ph; wide[o + 3] = v;
    }
    const al = sst(s, s + 25, t) * (1 - sst(WRAP.hit - 5, WRAP.hit + 65, t)) * (1 - 0.12 * k), e = r < 84 ? over : under;
    e.ribbon(K.THREAD, wide, N + 1, 0.38, al * 0.55, 0.85, k * 0.3, 0.35, 0);
    e.ribbon(K.THREAD, pts, N + 1, 0.86, al, 0.3, 0.2, 0.02, 0);
  }
}

/** A neighbour caught at the hit (`b` ms after it): a ring pulsing out from its edge, and sparks leaving the rim on the far side. */
export function drawCaught(under: FireBuf, b: number, T: Pt, d: number): void {
  if (b < 0) return;
  if (b <= 230) {
    const u = eOut(b / 230), r = lerp(0.9, 1.34, u);
    under.q(K.SHOCK, T.x, T.y, RX * r * 1.11, RY * r * 1.11, 0, 0.7, 0.95 * (1 - sst(0.35, 1, b / 230)), 0.4, 0.1, lerp(0.045 * 1.5, 0.045 * 0.6, u), 0.3, b * 0.0002);
  }
  const n = 12, dir = d > 0 ? PI : 0, cone = 1.5, life = 170, sd = 21;
  for (let z = 0; z < n; z++) {
    const p = (b - 40 * R(z, sd + 4)) / (life * 0.6 + life * 1.3 * R(z, sd + 1));
    if (p <= 0 || p >= 1) continue;
    const a = dir + ((z + R(z, sd) * 1.6) / n * 2 - 1) * cone, g = 0.35 + 0.9 * R(z, sd + 2), r = 1 + 0.6 * eOut(p) * g;
    under.q(K.SPARK, edgeX(T, a, r), edgeY(T, a, r), 52 * g * (1 - p) + 5, (1.6 + 2.4 * R(z, sd + 5)) * (1 - p * 0.5), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX),
      1 - p * 0.45, sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
}

/** How strongly the caller is calling `t` ms into a play whose calls start at `starts`: 0 still, 1 full cry. */
export function cryOf(t: number, starts: readonly number[]): number {
  let cry = 0;
  for (const z of starts) cry = Math.max(cry, sst(z + WRAP.call - 40, z + WRAP.call + 20, t) * (1 - sst(z + WRAP.call + 170, z + WRAP.call + 310, t)));
  return cry;
}

/** The caller's light, `t` ms into a play that ends at `stop`: its soft aura and the motes it gives off, under the cards. The
 *  living card's (no spirit) is a little quieter. */
export function drawAura(under: FireBuf, t: number, S: Pt, starts: readonly number[], stop: number, spirit: boolean): void {
  if (t < 0) return;
  const cry = cryOf(t, starts), on = sst(0, 90, t) * (1 - sst(stop - 300, stop - 40, t)), s = 1 + 0.06 * cry, br = 1 + 0.05 * Math.sin(t * 0.016), k = spirit ? 1 : 0.7;
  under.q(K.GLOW, S.x, S.y, RX * 1.75 * br * s * 1.25, RY * 1.75 * br * s * 1.25, 0, 0.42, (0.36 + 0.24 * cry) * on * k, 0.6);
  under.q(K.GLOW, S.x, S.y, RX * 1.34 * s * 1.25, RY * 1.34 * s * 1.25, 0, 0.64, (0.26 + 0.24 * cry) * on * k, 0.6);
  for (let z = 0; z < 9; z++) {
    const L = 820 * (0.5 + 0.5 * R(z, 31)), p = (t - R(z, 32) * 120) / L;
    if (p <= 0 || p >= 1) continue;
    const a = R(z, 33) * TAU, e = 0.95 + 0.1 * R(z, 34), r = 56 * eOut(p) * (0.4 + 0.8 * R(z, 35)), sz = 0.8 * (2 + 2.4 * R(z, 36)) * (1 - p * 0.5);
    const x = edgeX(S, a, e) + Math.cos(a) * r, y = edgeY(S, a, e) + Math.sin(a) * r;
    under.q(K.GLOW, x, y, sz * 3.4, sz * 3.4, 0, 0.55, 0.5 * (1 - p) * on, 1, z);
    under.q(K.GLOW, x, y, sz * 1.5, sz * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p) * on, 0.5, z);
  }
}

/** The beak lighting up while it calls, over the caller. */
export function drawBeak(over: FireBuf, t: number, S: Pt, starts: readonly number[], stop: number): void {
  const cry = cryOf(t, starts), out = sst(stop - 420, stop - 150, t);
  if (cry > 0.02) over.q(K.GLOW, S.x + 31, S.y - 43, 30 + 8 * Math.sin(t * 0.1), 30 + 8 * Math.sin(t * 0.1), 0, 0.9, 0.6 * cry * (1 - out), 0.6);
}

/** The spirit's pose: a see-through turquoise copy of its own card (88% at most), lit by the call, fading into its light. */
export function spiritPose(t: number, starts: readonly number[], stop: number): { s: number; rot: number; dy: number; flash: number; alpha: number } {
  const cry = cryOf(t, starts), out = sst(stop - 420, stop - 150, t);
  return {
    s: 1 + 0.06 * cry, rot: -0.05 * cry, dy: cry ? 1.4 * Math.sin(t * 0.12) * cry : 0,
    flash: Math.min(1, 0.3 + 0.45 * (1 - sst(20, 130, t)) + 0.12 * cry + 0.6 * out), alpha: 0.88 * sst(15, 95, t) * (1 - out),
  };
}
/** The living card's light while it calls (the Shop, a Start of Combat Echo): a soft turquoise wash, never over its numbers. */
export function cardLight(t: number, starts: readonly number[], stop: number): number {
  return (0.16 + 0.3 * cryOf(t, starts)) * sst(0, 90, t) * (1 - sst(stop - 300, stop - 40, t));
}

/** A neighbour while the waves pass and at the hit (`t` ms into its call): a little tremble, then a punch. */
export function neighbourPose(t: number): { rot: number; x: number; s: number } {
  const v = sst(WRAP.call + 95, WRAP.call + 145, t) * (1 - sst(WRAP.hit - 10, WRAP.hit + 110, t)), b = t - WRAP.hit;
  return { rot: 0.045 * v * Math.sin(t * 0.16), x: 2.6 * v * Math.sin(t * 0.21), s: b < 0 ? 1 : 1 - 0.15 * Math.exp(-b * 0.0115) * Math.cos(b * 0.021) };
}
/** A neighbour's flash at the hit: white hot, cooling through turquoise. `tint`: which of the fuel's colours, 1 to 4. */
export function neighbourFlash(t: number): { flash: number; tint: number } {
  const b = t - WRAP.hit;
  if (b < 0) return { flash: 0, tint: 4 };
  return { flash: 0.8 * (b < 50 ? 0.95 : 0.95 * Math.exp(-(b - 50) * 0.017)), tint: lerp(4, 1.3, sst(35, 120, b)) };
}
/** The view's small shake at the hit (concept px), `b` ms after it. */
export function viewShake(b: number): Pt {
  if (b < 0 || b > 420) return { x: 0, y: 0 };
  return { x: 4 * Math.exp(-b * 0.011) * Math.sin(b * 0.083), y: 4 * Math.exp(-b * 0.011) * Math.cos(b * 0.067) };
}
