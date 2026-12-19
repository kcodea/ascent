/**
 * WARHORN CAPTAIN, SOUND THE HORN (R-CAPTAIN-HORN-01, owner 2026-12-19): what the Shout looks like. The Captain's card rears back,
 * leans into the horn, and the light leaves with a hard gold flash, a glint off the horn and one oval ring. A short streak runs
 * under the cards to every other Dwarf, and each one lights up gold as its stats rise.
 *
 * This file is the picture alone, as a pure function of `t` (ms at 1x since the Shout): nothing here knows about the game, the
 * screen or the clock. Units: a card's frame is 190 wide.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { HORN, hornHitAt } from './hornTiming';

/** A card's frame width in this file's units. */
export const HORN_CARD_W = 190;
/** A struck Dwarf's card has settled this long after its hit. */
export const STRUCK_MS = 400;
/** A streak leaves this long before it lands. */
export const STREAK_MS = 190;
const RX = 90, RY = 108, TAU = Math.PI * 2;

const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export interface Pt { x: number; y: number }
/** One Dwarf it reaches. `i`: its place in the list (each streak bends its own way). `hit`: ms into the Shout it is struck. */
export interface Struck extends Pt { i: number; hit: number }
export const struck = (S: Pt, T: Pt, i: number): Struck => ({ x: T.x, y: T.y, i, hit: hornHitAt(T.x - S.x) });

// ───────────────────────────────────────────── the cards ─────────────────────────────────────────────

/** `lift`: how far off the table (its shadow). `flash` and `tint`: how lit it is, and how white (4) or gold (1) that light. */
export interface CardPose { s: number; rot: number; x: number; y: number; lift: number; flash: number; tint: number }
/** The Captain: rears back to 165, leans into the horn by 250, shivers while it sounds, and lies flat at home by 620. */
export function captainPose(t: number): CardPose {
  if (t < 0 || t >= HORN.card) return { s: 1, rot: 0, x: 0, y: 0, lift: 0, flash: 0, tint: 3 };
  const up = eIO(seg(t, 0, 150)) * (1 - eIn(seg(t, 165, HORN.blow + 15)));
  const out = eOut(seg(t, HORN.blow - 20, HORN.blow + 50)) * (1 - eIO(seg(t, 400, HORN.card)));
  const shiver = sst(HORN.blow, HORN.blow + 30, t) * (1 - sst(360, 480, t)), b = t - HORN.blow;
  return {
    rot: -0.13 * up + 0.055 * out + 0.01 * shiver * Math.sin(t * 0.11), x: -5 * up + 4 * out, y: 9 * up - 12 * out,
    s: 1 + 0.07 * up + 0.045 * out, lift: 0.45 * up + 0.3 * out, flash: b > 0 ? 0.5 * Math.exp(-b * 0.016) : 0, tint: 3,
  };
}
/** A struck Dwarf, `b` ms after its hit: punched in, white hot for a moment, then cooling through gold. */
export function dwarfPose(b: number): CardPose {
  if (b < 0 || b >= STRUCK_MS) return { s: 1, rot: 0, x: 0, y: 0, lift: 0, flash: 0, tint: 4 };
  return {
    s: 1 - 0.1 * Math.exp(-b * 0.0115) * Math.cos(b * 0.021), rot: 0, x: 0, y: 0, lift: 0,
    flash: 0.6 * (b < 50 ? 0.95 : 0.95 * Math.exp(-(b - 50) * 0.017)), tint: lerp(4, 1.3, sst(35, 120, b)),
  };
}

// ───────────────────────────────────────────── the light ─────────────────────────────────────────────

const line = new Float32Array(4 * 24);
const put = (i: number, x: number, y: number, w: number, u: number): void => { const o = i * 4; line[o] = x; line[o + 1] = y; line[o + 2] = w; line[o + 3] = u; };
const glow = (e: FireBuf, x: number, y: number, r: number, heat: number, al: number, add = 0.6): void => e.q(K.GLOW, x, y, r, r, 0, heat, al, add);
const halo = (e: FireBuf, T: Pt, r: number, al: number): void => e.q(K.GLOW, T.x, T.y, RX * r * 1.25, RY * r * 1.25, 0, 0.4, al, 0.6);

/** One oval ring pushing out from under a card. */
function pulse(e: FireBuf, b: number, T: Pt, far: number, ms: number, al: number): void {
  if (b < 0 || b >= ms) return;
  const p = b / ms, u = eOut(p), r = lerp(0.9, far, u) * 1.11;
  e.q(K.SHOCK, T.x, T.y, RX * r, RY * r, 0, 0.7, al * (1 - sst(0.35, 1, p)), 0.4, 0.1, lerp(0.075, 0.03, u), 0.3, b * 0.0002);
}
/** Gold splinters off a card's rim, outward along the table. */
function splinters(e: FireBuf, b: number, T: Pt, n: number, seed: number, far: number): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = (b - 40 * R(z, seed + 4)) / (138 + 299 * R(z, seed + 1));
    if (p <= 0 || p >= 1) continue;
    const a = (((z + R(z, seed) * 1.6) / n) * 2 - 1) * Math.PI, g = 0.35 + 0.9 * R(z, seed + 2), r = 1 + far * eOut(p) * g;
    e.q(K.SPARK, T.x + Math.cos(a) * RX * r, T.y + Math.sin(a) * RY * r, 52 * g * (1 - p) + 5, (1.6 + 2.4 * R(z, seed + 5)) * (1 - p * 0.5),
      Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), 1 - p * 0.45, sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
}
/** A few specks that drift off the rim and go out. */
function motes(e: FireBuf, b: number, T: Pt, seed: number): void {
  for (let z = 0; z < 7; z++) {
    const p = (b - R(z, seed + 1) * 120) / (420 * (0.5 + 0.5 * R(z, seed)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, seed + 2) * TAU, rim = 0.95 + 0.1 * R(z, seed + 3), r = 55 * eOut(p) * (0.4 + 0.8 * R(z, seed + 4)), s = (2 + 2.4 * R(z, seed + 5)) * (1 - p * 0.5);
    const x = T.x + Math.cos(a) * (RX * rim + r), y = T.y + Math.sin(a) * (RY * rim + r);
    e.q(K.GLOW, x, y, s * 3.4, s * 3.4, 0, 0.55, 0.5 * (1 - p), 1, z);
    e.q(K.GLOW, x, y, s * 1.5, s * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5, z);
  }
}

/** The light leaving the horn, `b` ms after the blow: a hard flash behind the card, a thin bright ring, needles of light all round,
 *  splinters off the rim, and a glint where the horn's bell meets the rim (upper right, away from the stat badges). */
function shine(under: FireBuf, over: FireBuf, b: number, S: Pt): void {
  if (b < 0 || b > 420) return;
  glow(under, S.x, S.y, 215, 0.85, 0.85 * Math.exp(-b * 0.013), 0.9);
  const p = b / 200, u = eOut(Math.min(1, p)), r = lerp(88, 205, u) * 1.11;
  if (p < 1) under.q(K.SHOCK, S.x, S.y, r, r, 0, 0.7, 1 - sst(0.4, 1, p), 0.4, 0.3, lerp(0.056, 0.021, u), 0.35, b * 0.0002);
  splinters(under, b, S, 15, 311, 0.9);
  const from = 92 + 70 * eOut(clamp(b / 170)), left = 1 - clamp(b / 230);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * TAU + 0.2 * R(k, 5), l = (34 + 36 * R(k, 6)) * left, cx = Math.cos(a) * 0.84, cy = Math.sin(a) * 1.08;
    if (l <= 2) continue;
    put(0, S.x + cx * from, S.y + cy * from, 0.6, 0);
    put(1, S.x + cx * (from + l * 0.5), S.y + cy * (from + l * 0.5), 4.2, 0.5);
    put(2, S.x + cx * (from + l), S.y + cy * (from + l), 0.5, 1);
    under.ribbon(K.STREAK, line, 3, 1, 0.95, 0.25, k * 0.1, 0.35, 0);
  }
  const x = S.x + 88, y = S.y - 72, g = eOut(clamp(b / 70)) * (1 - sst(90, 300, b));
  if (g <= 0.01) return;
  glow(over, x, y, 58 * g, 1, 0.8 * g, 0.9);
  over.q(K.STAR, x, y, 62 * g, 62 * g, 0.18 + b * 0.0016, 1, g, 0.7, 3);
}

/** The streak running to one Dwarf, under the cards: from the Captain's rim, bending a little, its tail catching up as it lands. */
function streak(e: FireBuf, t: number, S: Pt, d: Struck): void {
  if (t <= d.hit - STREAK_MS || t >= d.hit + 90) return;
  const gone = sst(d.hit, d.hit + 90, t), al = 0.9 * (1 - gone), head = eIO(seg(t, d.hit - STREAK_MS, d.hit)), tail = Math.max(0, head - 0.55 * (1 - gone));
  if (head - tail < 0.004 || al <= 0.01) return;
  const side = d.x < S.x ? -1 : 1, x0 = S.x + side * 92, y0 = S.y + (d.i & 1 ? 16 : -16), dx = d.x - x0, dy = d.y - y0, l = Math.hypot(dx, dy) || 1;
  const bend = d.i & 1 ? -52 : 52, mx = (x0 + d.x) / 2 - (dy / l) * bend, my = (y0 + d.y) / 2 + (dx / l) * bend, n = 20;
  const at = (u: number): Pt => { const v = 1 - u; return { x: v * v * x0 + 2 * v * u * mx + u * u * d.x, y: v * v * y0 + 2 * v * u * my + u * u * d.y }; };
  for (let q = 0; q < n; q++) {
    const v = q / (n - 1), p = at(lerp(tail, head, v));
    put(q, p.x, p.y, 15 * (0.12 + 0.88 * v) * Math.sqrt(1 - v ** 14), v);
  }
  e.ribbon(K.STREAK, line, n, 0.8, al, 0.25, d.i * 0.1, 0.35, 0);
  const p = at(head);
  glow(e, p.x, p.y, 39, 0.6, 0.8 * al, 0.8);
  glow(e, p.x, p.y, 15, 1, al, 0.5);
}

/** One Shout, `t` ms (1x) into it. */
export function drawHorn(under: FireBuf, over: FireBuf, t: number, S: Pt, dwarves: readonly Struck[]): void {
  if (t < 0 || t >= HORN.end) return;
  const { lift } = captainPose(t), b = t - HORN.blow;
  // his shadow slides away from under him and softens as the card comes up off the table
  if (lift > 0.02) under.q(K.DARK, S.x + 4 + 40 * lift, S.y + 9 + 54 * lift, RX * 1.45, RY * 1.45, 0, 0, 0.5 * Math.min(1, lift * 4), 0);
  shine(under, over, b, S);
  if (b > 0) { halo(under, S, 1.7, 0.6 * Math.exp(-b * 0.008)); pulse(under, b, S, 1.6, 300, 0.7); }
  for (const d of dwarves) {
    streak(under, t, S, d);
    const h = t - d.hit;
    if (h < 0) continue;
    halo(under, d, 1.55, 0.6 * Math.exp(-h * 0.008));
    motes(under, h, d, 200 + d.i);
    pulse(under, h, d, 1.45, 280, 0.75);
    splinters(under, h, d, 9, 140 + d.i, 0.6);
  }
}
