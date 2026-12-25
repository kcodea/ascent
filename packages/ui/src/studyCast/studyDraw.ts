/**
 * QUICK STUDY'S OWN CAST, the picture (R-FX-QUICK-STUDY-01, "Pass It On", violet). Two blades of fire run down the card's sides, meet at
 * the bottom, and the card burns up; the fire falls on into your spells, or into the minion that cast it, where Edge Fire takes over.
 *
 * A pure function of time and place, in Edge Fire's units and on Edge Fire's own surface: the violet is that surface's second colour set.
 * 0 ms = the card catches. A minion's or a rune's card jumps out of its caster `POP` ms before that.
 */
import { type FireBuf, K, R, RAMP_STEP, type StripPoint } from '../felFire/fireMesh';
import { clamp, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';

/** In ms at 1x. The fire reaches the first spell at `spells`, or the caster of a cast in a fight at `caster`. */
export const STUDY = { pop: 150, light: 8, meet: 195, caster: 250, spells: 340, end: 760 } as const;
/** A card that came out of a caster is this size beside one you dropped, and stands this far above it. */
export const SMALL = 0.56, ABOVE = 138;
/** The card's face in picture units at size 1: how wide it is drawn, and the half sizes the fire runs along. */
export const CARD_W = 182, HW = 80, HH = 124;
const VIOLET = RAMP_STEP;

export interface Pt { x: number; y: number }
/** The card this frame: where, how big (times its size at rest), how solid, how white hot. */
export interface CardPose extends Pt { s: number; al: number; hot: number }
const over = (u: number, k: number): number => { const c = clamp(u) - 1; return 1 + (k + 1) * c ** 3 + k * c * c; };

/** `from`: the caster's middle, for a card that jumps out of one. Null = gone. */
export function cardPose(t: number, at: Pt, from: Pt | null): CardPose | null {
  if (t >= 290) return null;
  const n = from ? seg(t, -STUDY.pop, -10) : 1, u = eOut(n), gone = sst(185, 275, t), swell = t < 60 ? sst(0, 60, t) : 1 - sst(60, 190, t);
  return {
    x: from ? lerp(from.x, at.x, u) : at.x, y: from ? lerp(from.y, at.y, u) : at.y,
    s: (from ? lerp(0.25, 1, over(n, 1.5)) : 1) * (1 + 0.07 * swell - 0.3 * gone),
    al: (1 - gone) * (from ? sst(0, 0.25, n) : 1),
    hot: Math.min(1, 0.12 * sst(10, 190, t) + 0.8 * sst(165, 215, t) + (from ? 0.75 * (1 - sst(0.2, 1, n)) : 0)),
  };
}

const N = 24;
const wide: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const core: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const P: Pt = { x: 0, y: 0 };
/** A burning ribbon along `path` (which leaves its answer in `P`). */
function ribbon(o: FireBuf, path: (u: number) => void, tail: number, head: number, w: number, al: number, seed: number, t: number, n: number): void {
  if (head - tail < 0.012 || al <= 0.01) return;
  for (let i = 0; i <= n; i++) {
    const v = i / n, a = wide[i]!, b = core[i]!;
    path(lerp(tail, head, v));
    a[0] = b[0] = P.x; a[1] = b[1] = P.y;
    a[2] = w * (0.1 + 0.9 * v ** 1.1) * (1 - 0.3 * sst(0.9, 1, v)); b[2] = a[2] * 0.34;
    a[3] = lerp(0.4, 0.95, v); b[3] = 1;
    a[4] = b[4] = al * sst(0, 0.2, v);
    a[5] = lerp(0.5, 0.04, v); b[5] = a[5] * 0.6;
    a[6] = b[6] = v;
  }
  o.strip(wide, n + 1, VIOLET + seed, 1.6, t * 0.004, 0.15);
  o.strip(core, n + 1, VIOLET + seed + 3, 2.2, t * 0.006, 0.12);
}
function sparks(o: FireBuf, b: number, x: number, y: number, n: number, sd: number, sp: number, life: number, size = 1): void {
  if (b < 0) return;
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.45 + 0.75 * R(k, sd)));
    if (p >= 1) continue;
    const a = (R(k, sd + 1) * 2 - 1) * Math.PI, s = sp * (0.25 + 0.95 * R(k, sd + 2)), q = Math.exp(-b * 0.0075), f = (1 - q) / 7.5, z = size * (2 + 3 * R(k, sd + 3)) * (1 - p * 0.6);
    o.q(K.SPARK, x + Math.cos(a) * s * f, y + Math.sin(a) * s * f, z * 1.6 + s * q * 0.026, z, a, 1 - p * 0.5, sst(1, 0.6, p), 0.35, VIOLET + (k % 40));
  }
}

/** One side of the card, from the middle of its top (0) down to the middle of its bottom (1). */
function side(at: Pt, z: number, sg: number, u: number): void {
  const w = HW * z, h = HH * z, foot = h - 6 * z;
  let x: number, y: number;
  if (u < 0.3) { const a = ((u / 0.3) * Math.PI) / 2; x = Math.sin(a) * w; y = -h + 30 * z * (1 - Math.cos(a)) + 4 * z; }
  else if (u < 0.8) { x = w; y = lerp(-h + 34 * z, h - 12 * z, (u - 0.3) / 0.5); }
  else { x = lerp(w, 0, (u - 0.8) / 0.2); y = lerp(h - 12 * z, foot, (u - 0.8) / 0.2); }
  P.x = at.x + sg * x; P.y = at.y + y;
}

/** What the fire falls into: where, and when it gets there. */
export interface Aim extends Pt { hit: number }
/** Everything at `t` ms. `z`: the card's size. `lite`: fewer lengths to a ribbon (phones). */
export function drawStudy(o: FireBuf, t: number, at: Pt, z: number, from: Pt | null, aims: readonly Aim[], lite = false): void {
  const q = z < 1 ? z * 1.18 : 1, segs = lite || aims.length > 5 ? 14 : N, fx = at.x, fy = at.y + (HH - 6) * z;
  if (from && t > -STUDY.pop && t < 120) {
    const n = seg(t, -STUDY.pop, -10);
    o.q(K.GLOW, lerp(from.x, at.x, n), lerp(from.y, at.y, n), 130 * z, 150 * z, 0, 0.5, 0.8 * (1 - sst(-20, 120, t)), 0.45, VIOLET);
  }
  if (t < 0 || t > STUDY.end) return;
  const al = 1 - sst(200, 290, t), h = seg(t, STUDY.light, STUDY.meet) ** 1.35;
  o.q(K.GLOW, at.x, at.y, 170 * z, 200 * z, 0, 0.4, 0.35 * sst(0, 120, t) * al, 0.45, VIOLET);
  if (h > 0) {
    for (const sg of [-1, 1]) {
      if (al > 0) {
        ribbon(o, (u) => side(at, z, sg, u), Math.max(0, h - 0.62), h, 19 * q, al, sg + 5, t, segs);
        side(at, z, sg, h);
        o.q(K.GLOW, P.x, P.y, 40 * q, 40 * q, 0, 0.75, 0.9 * al, 0.45, VIOLET);
        o.q(K.GLOW, P.x, P.y, 16 * q, 16 * q, 0, 1, al, 0.2, VIOLET);
      }
      for (let k = 0; k < 13; k++) { const w = k / 13; side(at, z, sg, w); sparks(o, t - STUDY.light - (STUDY.meet - STUDY.light) * w ** (1 / 1.35), P.x, P.y, 2, k * 7 + sg * 40 + 200, 170 * q, 330, 0.9); }
    }
  }
  const b = t - STUDY.meet;
  if (b >= 0) {
    const g = Math.exp(-b * 0.013), sr = (80 + 60 * eOut(b / 200)) * q;
    o.q(K.GLOW, fx, fy, 110 * q, 96 * q, 0, 0.55, 0.85 * g, 0.45, VIOLET);
    o.q(K.STAR, fx, fy, sr, sr, 0.3, 1, g, 0.3, VIOLET + 4);
    sparks(o, b, fx, fy, 24, 300, 560 * q, 380);
    // What is left of the card: embers over where it stood.
    for (let k = 0; k < 46; k++) {
      const p = (b - 70 * R(k, 31)) / (420 * (0.6 + 0.5 * R(k, 32)));
      if (p <= 0 || p >= 1) continue;
      const x = at.x + ((R(k, 33) * 2 - 1) * HW * 0.9 + 16 * Math.sin(p * 5 + k)) * z, y = at.y + ((R(k, 34) * 2 - 1) * HH * 0.9 - (70 * p * p + 14 * p)) * z, r = (2 + 3.4 * R(k, 35)) * (1 - p * 0.6) * q;
      o.q(K.GLOW, x, y, r * 2.8, r * 2.8, 0, 0.5, 0.5 * (1 - p), 0.5, VIOLET + k);
      o.q(K.GLOW, x, y, r, r, 0, 1, 1 - p, 0.3, VIOLET + k);
    }
  }
  const n = aims.length;
  for (let j = 0; j < n; j++) {
    const c = aims[j]!, lean = n > 1 ? ((j / (n - 1)) * 2 - 1) * (from ? 120 : 46) : 0, leave = STUDY.meet + 10 + Math.min(28, j * 14);
    const v = seg(t, leave, c.hit) ** 1.5, k = sst(c.hit, c.hit + 110, t);
    if (v > 0 && k < 1) {
      const path = (u: number): void => {
        const w = 1 - u, A = w * w * w, B = 3 * w * w * u, D = 3 * w * u * u, E = u * u * u;
        P.x = A * fx + B * (fx + lean) + D * c.x + E * c.x; P.y = A * fy + B * (fy + 34) + D * (c.y - 60) + E * c.y;
      };
      ribbon(o, path, Math.max(k, v - 0.6), Math.max(v, k + 0.02), 25 * (from ? 0.8 : 1), 1 - k * 0.6, (j % 6) * 9 + 6, t, segs);
      if (v < 1) { path(v); o.q(K.GLOW, P.x, P.y, 46 * q, 46 * q, 0, 0.75, 0.9, 0.45, VIOLET); o.q(K.GLOW, P.x, P.y, 18 * q, 18 * q, 0, 1, 1, 0.2, VIOLET); }
    }
    const e = t - c.hit;
    if (e >= 0 && e < 420) {
      const f = Math.exp(-e * 0.014), r = 60 + 34 * eOut(e / 200);
      o.q(K.GLOW, c.x, c.y, 70, 58, 0, 0.55, 0.75 * f, 0.45, VIOLET);
      o.q(K.STAR, c.x, c.y, r, r, 0.3, 1, f, 0.3, VIOLET + (j % 40));
      sparks(o, e, c.x, c.y, 14, 20 + j * 9, 520, 360);
    }
  }
}
