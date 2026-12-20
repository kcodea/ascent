/**
 * THE SKULL BREAKS (R-GRIM-SKULL-01, owner 2026-12-18): what Grim's Echo looks like. His bone mask comes up off the table toward
 * the viewer, green fire lights in its eyes, it shakes and cracks and breaks apart. One shard of it flies to each Beast and
 * strikes it in green. All the light lies flat on the table under the cards; only the mask and its shards are above them.
 *
 * This file is the picture alone, as a pure function of `t` (ms at 1x since the Echo skull burst): nothing here knows about the
 * game, the screen or the clock. Units: a card's frame is 190 wide. Angles turn clockwise, 0 to the right.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { PIECES, type MaskMesh, type PiecePose } from './maskMesh';
import { SHOCK, THREAD } from './skullFuel';
import { SKULL } from './skullTiming';

/** A card's frame width in this file's units. */
export const SKULL_CARD_W = 190;
const RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2;
const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export interface Pt { x: number; y: number }

// ───────────────────────────────────────────── the poses ─────────────────────────────────────────────

export interface CardPose { s: number; x: number; flash: number; tint: number }
/** A struck Beast's card, `b` ms after its hit: punched in and nudged away from Grim, pale for a moment, then cooling through green. */
export function beastPose(b: number, dir: number): CardPose {
  if (b < 0) return { s: 1, x: 0, flash: 0, tint: 4 };
  return {
    s: 1 - 0.12 * Math.exp(-b * 0.0115) * Math.cos(b * 0.021), x: dir * 8 * Math.exp(-b * 0.011) * Math.cos(b * 0.05),
    flash: 0.57 * (b < 50 ? 1 : Math.exp(-(b - 50) * 0.017)), tint: lerp(4, 1.3, sst(35, 120, b)),
  };
}
/** Grim's own card burning away as the Echo skull bursts: how much is eaten, how lit it is, its size. */
export function burnPose(t: number): { s: number; er: number; flash: number } {
  return { s: 1 + 0.06 * sst(-40, 60, t), er: sst(0, 230, t), flash: 0.5 * sst(-40, 30, t) * (1 - sst(60, 200, t)) };
}
/** The view's small shake: when the mask breaks and when the shards land. */
export function viewShake(t: number): Pt {
  let x = 0, y = 0;
  for (const [at, a, sd] of [[SKULL.shatter, 5.5, 0], [SKULL.hit, 3.5, 2]] as const) {
    const b = t - at;
    if (b < 0 || b > 420) continue;
    const k = a * Math.exp(-b * 0.011);
    x += k * Math.sin(b * 0.083 + sd); y += k * Math.cos(b * 0.067 + sd * 2);
  }
  return { x, y };
}

// ───────────────────────────────────────────── the light ─────────────────────────────────────────────

const pts = new Float32Array(4 * 32);
const put = (i: number, x: number, y: number, w: number, u: number): void => { const o = i * 4; pts[o] = x; pts[o + 1] = y; pts[o + 2] = w; pts[o + 3] = u; };
const strand = (e: FireBuf, n: number, heat: number, alpha: number, seed: number, add = 0.25): void => e.ribbon(THREAD, pts, n, heat, alpha, add, seed, 0.35, 0);
const halo = (e: FireBuf, T: Pt, r: number, heat: number, alpha: number): void => e.q(K.GLOW, T.x, T.y, RX * r * 1.25, RY * r * 1.25, 0, heat, alpha, 0.6);
const glow = (e: FireBuf, x: number, y: number, r: number, heat: number, alpha: number, add: number): void => e.q(K.GLOW, x, y, r, r, 0, heat, alpha, add);

/** A ring in the card's own shape, pushed out from under it. */
function pulse(e: FireBuf, b: number, T: Pt, far: number, ms: number, alpha: number, w = 0.05): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.9, far, u) * 1.11;
  e.q(SHOCK, T.x, T.y, RX * r, RY * r, 0, 0.7, alpha * (1 - sst(0.35, 1, b / ms)), 0.4, 0.1, lerp(w * 1.5, w * 0.6, u), 0.3, b * 0.0002);
}
/** Wisps of light that curl out from the rim. */
function wisps(e: FireBuf, b: number, T: Pt, n: number, sd: number, far: number, w: number, alpha: number): void {
  for (let z = 0; z < n; z++) {
    const p = b / (420 * (0.6 + 0.5 * R(z, sd)));
    if (p >= 1) continue;
    const a = ((z + 0.5 + (R(z, sd + 1) - 0.5) * 0.8) / n) * TAU - PI, cu = (z & 1 ? -1 : 1) * (0.3 + 0.45 * R(z, sd + 3)), rc = far * (0.7 + 0.75 * R(z, sd + 4));
    const h = eOut(Math.min(1, p * 1.15)), tl = h * eIO(clamp((p - 0.1) / 0.9));
    if (h - tl < 0.03) continue;
    for (let q = 0; q <= 14; q++) {
      const v = q / 14, s = lerp(tl, h, v), r = 0.9 + rc * s, g = a + cu * s * s;
      put(q, T.x + Math.cos(g) * RX * r, T.y + Math.sin(g) * RY * r, w * (1 - p * 0.55) * Math.sin(PI * (0.02 + 0.96 * v)) ** 0.8, v);
    }
    strand(e, 15, 0.75 - 0.4 * p, alpha * (1 - sst(0.55, 1, p)), R(z, sd + 5));
  }
}
/** A little light drawn in from all round as the mask comes up. */
function gather(e: FireBuf, t: number, S: Pt): void {
  for (let z = 0; z < 14; z++) {
    const s = 100 + R(z, 31) * 121.5, g = seg(t, s, s + 270 * (0.45 + 0.1 * R(z, 34)));
    if (g <= 0 || g >= 1) continue;
    const an = R(z, 32) * TAU + 0.6 * g, r = lerp(185 * (0.6 + 0.6 * R(z, 33)), 70, eIn(g));
    e.q(K.SPARK, S.x + Math.cos(an) * r, S.y + Math.sin(an) * r, 8 + 30 * g, 3.2, an + PI, 0.5 + 0.5 * g, sst(0, 0.25, g), 0.4, z);
  }
}
/** Splinters that skid out over the table from where it broke. */
function splinters(e: FireBuf, b: number, S: Pt): void {
  for (let k = 0; k < 20; k++) {
    const p = b / (360 * (0.4 + 0.75 * R(k, 7)));
    if (p >= 1) continue;
    const a = (R(k, 8) + R(k, 13) - 1) * PI, s = 780 * (0.25 + 0.95 * R(k, 9)), v = s * Math.exp(-b * 0.0065), f = (s - v) / 6.5, z = 0.8 * (2 + 2.6 * R(k, 10)) * (1 - p * 0.55);
    e.q(K.SPARK, S.x + Math.cos(a) * f, S.y - 14 + Math.sin(a) * f, z * 2 + v * 0.034, z, a, 1 - p * 0.6, sst(1, 0.55, p), 0.3, k);
  }
}
/** A struck Beast: a green ring, a second softer one, a few splinters off its rim, wisps and motes. All of it under the card. */
function strike(e: FireBuf, b: number, T: Pt, i: number): void {
  if (b < 0) return;
  halo(e, T, 1.75, 0.42, 0.54 * Math.exp(-b * 0.009));
  pulse(e, b, T, 1.52, 340, 0.72);
  pulse(e, b - 70, T, 1.277, 320, 0.36, 0.035);
  for (let z = 0; z < 11; z++) {
    const sd = 40 + i, p = (b - 40 * R(z, sd + 4)) / (138 + 299 * R(z, sd + 1));
    if (p <= 0 || p >= 1) continue;
    const a = ((z + R(z, sd) * 1.6) / 11) * TAU - PI, g = 0.35 + 0.9 * R(z, sd + 2), r = 1 + 0.95 * eOut(p) * g;
    e.q(K.SPARK, T.x + Math.cos(a) * RX * r, T.y + Math.sin(a) * RY * r, 52 * g * (1 - p) + 5, (1.6 + 2.4 * R(z, sd + 5)) * (1 - p * 0.5), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), 1 - p * 0.45, sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
  wisps(e, b, T, 5, 60 + i, 0.8, 13, 0.72);
  for (let z = 0; z < 4; z++) {
    const sd = 80 + i, p = (b - 30 - R(z, sd + 1) * 80) / (480 * (0.5 + 0.5 * R(z, sd)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, sd + 2) * TAU, o = 0.95 + 0.1 * R(z, sd + 3), r = 70 * eOut(p) * (0.4 + 0.8 * R(z, sd + 4)), s = (2 + 2.4 * R(z, sd + 5)) * (1 - p * 0.5);
    const x = T.x + Math.cos(a) * (RX * o + r), y = T.y + Math.sin(a) * (RY * o + r);
    glow(e, x, y, s * 3.4, 0.55, 0.5 * (1 - p), 1);
    glow(e, x, y, s * 1.5, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5);
  }
}

// ───────────────────────────────────────────── the mask ─────────────────────────────────────────────

/** The mask rising, its eyes alight, shaking apart. `t` before `SKULL.shatter`. */
function mask(over: FireBuf, m: MaskMesh, t: number, S: Pt): void {
  const up = eOut(seg(t, 40, 280)), q = sst(310, 378, t), ey = sst(240, 290, t), s = lerp(0.5, 0.83, up) * (1 + 0.05 * q);
  const w = 200 * s, h = 266 * s, x = S.x + 2.6 * q * Math.sin(t * 0.7), y = S.y - 14 * up;
  m.whole(x, y, w, h, 0.02 * Math.sin(t * 0.008), 0.7 * up, sst(20, 110, t), 0.12 + 0.45 * q, 0.18 * eIn(q));
  if (ey > 0) for (const side of [-1, 1]) {
    const ex = x + side * w * 0.2, y0 = y - h * 0.03;
    glow(over, ex, y0, 54 * s * ey, 0.6, 0.68 * ey, 0.8);
    glow(over, ex, y0, 17 * s * ey, 1, ey, 0.4);
    for (let k = 0; k < 3; k++) {
      const a = -PI / 2 + side * (0.35 + 0.25 * k) + 0.2 * Math.sin(t * 0.02 + k), l = (44 + 16 * k) * s * ey;
      over.q(K.TONGUE, ex + Math.cos(a) * l * 0.42, y0 + Math.sin(a) * l * 0.42, l * 0.42, l, a + PI / 2, 0.9, 0.65 * ey, 0.12, k + side * 3, 0.12 + 0.25 * R(k + Math.floor(t / 60), 3), 1, t * 0.004 + k);
    }
  }
  if (q > 0) for (let k = 0; k < 5; k++) { // glowing cracks run out from between the eyes
    const a = (k / 5) * TAU + 0.4, l = q * 95 * s, dx = Math.cos(a) * l, dy = Math.sin(a) * l * 1.2, d = Math.hypot(dx, dy) || 1;
    for (let j = 0; j <= 5; j++) {
      const u = j / 5, o = j > 0 && j < 5 ? (R(j, k + 2) - 0.5) * 18 : 0;
      put(j, x + dx * u - (dy / d) * o, y - 10 + dy * u + (dx / d) * o, 6 * (1 - j / 7), u);
    }
    strand(over, 6, 1, 0.75, k * 0.2, 0.3);
  }
}

const pose: PiecePose = { x: 0, y: 0, rot: 0, s: 1, al: 1, li: 0 };
/** The mask in pieces, `b` ms after it broke: they leave fast, tumble, and are gone before they get far. */
function shards(m: MaskMesh, b: number, S: Pt): void {
  const v = eOut(clamp(b / 420));
  if (v >= 1) return;
  PIECES.forEach((p, i) => {
    const k = 0.7 + 0.8 * R(i, 5);
    pose.x = (p.c[0] - 0.5) * 310 * v * k; pose.y = (p.c[1] - 0.5) * 310 * v * k;
    pose.rot = (R(i, 3) - 0.5) * 5 * v; pose.s = (1 + 0.3 * Math.sin(PI * v)) * (1 - 0.5 * v); pose.al = 1 - sst(0.4, 1, v); pose.li = 0.35 * (1 - v);
    m.piece(i, S.x, S.y - 14, 166, 221, pose);
  });
}
/** The one shard that flies to Beast `i`, with a thin green trail under the cards. `g` 0 to 1 is its flight. */
function flight(under: FireBuf, m: MaskMesh, g: number, S: Pt, T: Pt, i: number): void {
  const dx = T.x - S.x, dy = T.y - (S.y - 20), l = Math.hypot(dx, dy) || 1, bend = (T.x > S.x ? -1 : 1) * (30 + 20 * (i % 2)) * 2;
  const cx = (S.x + T.x) / 2 - (dy / l) * bend, cy = (S.y - 20 + T.y) / 2 + (dx / l) * bend; // the bend's handle: the path passes half as far out
  const at = (u: number): Pt => ({ x: (1 - u) ** 2 * S.x + 2 * u * (1 - u) * cx + u * u * T.x, y: (1 - u) ** 2 * (S.y - 20) + 2 * u * (1 - u) * cy + u * u * T.y });
  const v = eIn(g) * 0.5 + g * 0.5, p = at(v), from = Math.max(0, v - 0.6);
  if (v - from > 0.004) {
    for (let q = 0; q <= 20; q++) { const u = q / 20, o = at(lerp(from, v, u)); put(q, o.x, o.y, 17 * (0.12 + 0.88 * u) * Math.sqrt(Math.max(0, 1 - u ** 14)), u); }
    strand(under, 21, 0.8, 0.75, i * 0.2);
    glow(under, p.x, p.y, 44, 0.6, 0.6, 0.8);
    glow(under, p.x, p.y, 17, 1, 0.75, 0.5);
  }
  const n = (3 + i * 4) % PIECES.length, c = PIECES[n]!.c;
  pose.x = -(c[0] - 0.5) * 190; pose.y = -(c[1] - 0.5) * 253; pose.rot = g * 9 + i; pose.s = 1 + 0.35 * Math.sin(PI * g); pose.al = 1; pose.li = 0.25;
  m.piece(n, p.x, p.y, 190, 253, pose);
}

/** One Echo of his, `t` ms after the purple skull burst. `S` is the middle of his slot, `targets` the Beasts he gives to; one of
 *  them may be Grim (an Echo set off while he lives), and then no shard has to fly there. */
export function drawSkull(under: FireBuf, over: FireBuf, m: MaskMesh, t: number, S: Pt, targets: readonly (Pt & { self?: boolean })[]): void {
  if (t <= 0 || t > SKULL.end) return;
  const b = t - SKULL.shatter;
  halo(under, S, 1.3, 0.4, 0.55 * Math.exp(-t * 0.008));
  pulse(under, t, S, 1.42, 320, 0.55);
  if (b < 0) {
    halo(under, S, 1.35, 0.35, 0.55 * sst(20, 110, t));
    gather(under, t, S);
    if (t > 20) mask(over, m, t, S);
    return;
  }
  halo(under, S, 1.85, 0.5, 0.7 * Math.exp(-b * 0.008));
  pulse(under, b, S, 1.95, 420, 0.7, 0.045);
  wisps(under, b, S, 7, 9, 0.9, 11, 0.7);
  splinters(over, b, S);
  shards(m, b, S);
  const g = seg(t, SKULL.shatter, SKULL.hit);
  targets.forEach((T, i) => {
    if (g < 1 && !T.self) flight(under, m, g, S, T, i);
    strike(under, t - SKULL.hit, T, i);
  });
}
