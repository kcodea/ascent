/** The small pieces the tribe buffs are built from (R-TRIBE-BUFF-01), as the approved sketches had them. Pure: time in, pictures
 *  out. Every picture lies on the table UNDER the cards; the light on a card is `CardLight`. Units: a card's frame is 190 wide. */
import type { Off } from '../cardCarry';
import { R } from '../felFire/fireMesh';
import { K, type Pen } from './tribeMesh';

export const RX = 90, RY = 108, TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const eIn = (x: number): number => x * x * x;
export const eOut = (x: number): number => 1 - (1 - x) ** 3;
export const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const bump = (t: number, a: number, b: number): number => Math.sin(PI * seg(t, a, b));

/** The game's minions stand closer together than the sketch's (about 170 apart, not 236), so whatever spreads out round a card spreads
 *  this much of the way: the rings of two neighbours meet as they do in the sketch instead of piling up. `r`: in card radii. */
export const SPREAD = 0.74;
export const spread = (r: number): number => (r > 1 ? 1 + (r - 1) * SPREAD : r);

/** One minion of a play. `hit`: when the effect reaches it (ms). `d`, `gap`: which side of the giver, and how far along the row. */
export interface Node { x: number; y: number; k: number; i: number; hit: number; d: number; gap: number; /** Its colour set (`setOf`). */ set: number; /** Where its card really is, from its slot; absent: in it. */ off?: Off }
/** One giver's buff to its row. `ln`: the table's side of the row a ribbon runs along (-1 on yours, 1 on the enemy's). `lite`: the
 *  loose sparks and motes are left out (many plays at once, a phone). `key` changes whenever a minion joins or moves. */
export interface Row { S: Node; T: Node[]; ln: number; lite: boolean; key: number }

export const glow = (e: Pen, x: number, y: number, r: number, heat: number, al: number, ad = 0.6): void => e.q(K.GLOW, x, y, r, r, 0, heat, al, ad);
/** A soft light the shape of a card, coming out from under it. */
export const halo = (e: Pen, c: Node, r: number, heat: number, al: number, ad = 0.6): void => e.q(K.GLOW, c.x, c.y, RX * r * c.k * 1.25, RY * r * c.k * 1.25, 0, heat, al, ad);
export const head = (e: Pen, x: number, y: number, s: number, al: number): void => { glow(e, x, y, s * 2.5, 0.48, 0.75 * al, 0.7); glow(e, x, y, s, 0.9, al, 0.3); };

/** A bright line along a card's rim, from angle `a0` to `a1`. */
export function rim(e: Pen, c: Node, a0: number, a1: number, w: number, heat: number, al: number, sd: number, r: number, flat = false): void {
  const span = Math.abs(a1 - a0);
  if (span < 0.03 || al <= 0.01) return;
  const n = Math.max(6, Math.ceil(span / 0.2));
  e.start();
  for (let i = 0; i <= n; i++) {
    const v = i / n, a = lerp(a0, a1, v), k = c.k * r;
    e.pt(c.x + Math.cos(a) * 81 * k, c.y + Math.sin(a) * 102 * k, w * (flat ? 1 : Math.sin(PI * (0.03 + 0.94 * v)) ** 0.6), v);
  }
  e.thread(heat, al, sd);
}
export interface ShockLook { w?: number; trail?: number; heat?: number; ad?: number; from?: number; /** Drawn a little out of focus. */ soft?: boolean }
/** A shock in the card's own shape, pushed out from under it. */
export function pulse(e: Pen, b: number, c: Node, far: number, ms: number, al: number, o: ShockLook = {}): void {
  if (b < 0 || b > ms) return;
  const { w = 0.05, trail = 0.3, heat = 0.7, ad = 0.4, from = 0.9, soft = false } = o, u = eOut(b / ms), r = lerp(from, spread(far), u);
  let line = lerp(w * 1.5, w * 0.6, u), a = al * (1 - sst(0.35, 1, b / ms));
  if (soft) { const wide = Math.hypot(line, 0.034 / r); a *= line / wide; line = wide; }
  e.q(K.SHOCK, c.x, c.y, RX * c.k * r * 1.11, RY * c.k * r * 1.11, 0, heat, a, ad, 0.1, line, trail, b * 0.0002);
}
/** A round shock from any point, out of focus. */
export function shock(e: Pen, b: number, x: number, y: number, r0: number, r1: number, ms: number, al: number, w: number, trail: number, heat: number, sq: number): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(r0, r1, u), line = lerp(w * 1.6, w * 0.6, u), wide = Math.hypot(line, 3.4 / r);
  e.q(K.SHOCK, x, y, r * 1.11, r * sq * 1.11, 0, heat, (al * (1 - sst(0.4, 1, b / ms)) * line) / wide, 0.4, 0.3, wide, trail, b * 0.0002);
}
/** A small aura that leaves the card's rim, spreads outward and thins out: no line, no ring. */
export function aura(e: Pen, b: number, c: Node, far: number, ms: number, al: number, heat: number): void {
  if (b < 0 || b > ms) return;
  const v = b / ms, k = c.k * 1.7;
  e.q(K.AURA, c.x, c.y, RX * k, RY * k, 0, heat, 0.66 * al * sst(0, 0.14, v) * (1 - sst(0.32, 1, v)), 0.45, 0.13 + c.i * 0.21, lerp(-0.04, far * SPREAD, eOut(v)), 0.6 * sst(0.3, 1, v) + 2, b * 0.004);
}
/** Where the sketch bent the table under a ring, a faint swell of light rides with it instead. `amt`: the sketch's bend. */
export function swell(e: Pen, c: Node, amt: number, r: number, w: number, turn: number): void {
  e.q(K.SWELL, c.x, c.y, RX * 2 * c.k, RY * 2 * c.k, 0, 0.42, 0.07 * amt, 0.6, 0.13 + c.i * 0.21, spread(r), w, turn);
}
/** Sparks that leave the whole rim. */
export function rimSparks(e: Pen, b: number, c: Node, count: number, sd: number, far: number, life: number, size: number, heat: number, al: number): void {
  if (b < 0) return;
  const n = Math.round(count * 0.75);
  for (let z = 0; z < n; z++) {
    const p = (b - 40 * R(z, sd + 4)) / (life * 0.6 + life * 1.3 * R(z, sd + 1));
    if (p <= 0 || p >= 1) continue;
    const a = ((z + R(z, sd) * 1.6) / n) * TAU - PI, g = 0.35 + 0.9 * R(z, sd + 2), r = (1 + far * eOut(p) * g) * c.k;
    e.q(K.SPARK, c.x + Math.cos(a) * RX * r, c.y + Math.sin(a) * RY * r, (52 * g * (1 - p) + 5) * c.k * size, (1.6 + 2.4 * R(z, sd + 5)) * c.k * size * (1 - p * 0.5), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), heat * (1 - p * 0.45), al * sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
}
/** Curling wisps thrown out from the rim. */
export function wisps(e: Pen, b: number, c: Node, n: number, sd: number, far: number, life: number, w: number, al: number): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = b / (life * (0.6 + 0.5 * R(z, sd)));
    if (p >= 1) continue;
    const a = ((z + 0.5 + (R(z, sd + 1) - 0.5) * 0.8) / n) * TAU - PI, cu = (z & 1 ? -1 : 1) * (0.3 + 0.45 * R(z, sd + 3)), rc = far * (0.7 + 0.75 * R(z, sd + 4));
    const h = eOut(Math.min(1, p * 1.15)), tl = h * eIO(clamp((p - 0.1) / 0.9));
    if (h - tl < 0.03) continue;
    e.start();
    for (let q = 0; q <= 10; q++) {
      const v = q / 10, s = lerp(tl, h, v), g = a + cu * s * s, r = (0.9 + rc * s) * c.k;
      e.pt(c.x + Math.cos(g) * RX * r, c.y + Math.sin(g) * RY * r, w * c.k * (1 - p * 0.55) * Math.sin(PI * (0.02 + 0.96 * v)) ** 0.8, v);
    }
    e.thread(0.75 - 0.4 * p, al * (1 - sst(0.55, 1, p)), R(z, sd + 5));
  }
}
/** Glowing dust drifting off the rim. */
export function motes(e: Pen, b: number, c: Node, n: number, sd: number, far: number, life: number, size: number, al = 1): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = (b - R(z, sd + 1) * 120) / (life * (0.5 + 0.5 * R(z, sd)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, sd + 2) * TAU, k = c.k * (0.95 + 0.1 * R(z, sd + 3)), r = far * c.k * eOut(p) * (0.4 + 0.8 * R(z, sd + 4)), s = size * (2 + 2.4 * R(z, sd + 5)) * (1 - p * 0.5);
    const x = c.x + Math.cos(a) * (RX * k + r), y = c.y + Math.sin(a) * (RY * k + r);
    e.q(K.GLOW, x, y, s * 3.4, s * 3.4, 0, 0.55, 0.5 * al * (1 - p), 1, z);
    e.q(K.GLOW, x, y, s * 1.5, s * 1.5, 0, 0.97 - p * 0.3, al * sst(1, 0.5, p), 0.5, z);
  }
}
/** The small answer an ally gives when the light reaches it. */
export function soften(e: Pen, b: number, c: Node, m: number): void {
  if (b < 0 || b > 700) return;
  halo(e, c, 1.42, 0.45, 0.6 * Math.exp(-b * 0.007));
  if (m > 0) motes(e, b, c, m, 80 + c.i, 42, 440, 0.8, 0.8);
}

/** A smooth line through points (Catmull-Rom), read by length. */
export interface Curve { len: number; at: (u: number) => readonly [number, number]; ang: (u: number) => number }
export function curve(P: readonly (readonly [number, number])[], n: number): Curve {
  const xs = new Float32Array(n + 1), ys = new Float32Array(n + 1), L = new Float32Array(n + 1), m = P.length - 1;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * m, k = Math.min(m - 1, Math.floor(u)), f = u - k, a = P[Math.max(0, k - 1)]!, b = P[k]!, c = P[k + 1]!, d = P[Math.min(m, k + 2)]!;
    const on = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f);
    xs[i] = on(0); ys[i] = on(1);
    if (i > 0) L[i] = L[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!);
  }
  const at = (u: number): readonly [number, number] => {
    const s = clamp(u) * L[n]!;
    let lo = 1, hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (L[mid]! < s) lo = mid + 1; else hi = mid; }
    const f = (s - L[lo - 1]!) / (L[lo]! - L[lo - 1]! || 1);
    return [lerp(xs[lo - 1]!, xs[lo]!, f), lerp(ys[lo - 1]!, ys[lo]!, f)];
  };
  return { len: L[n]!, at, ang: (u) => { const a = at(u - 0.02), b = at(u + 0.02); return Math.atan2(b[1] - a[1], b[0] - a[0]); } };
}

/** A curve from the middle of one card to the middle of another, bowed `h` to one side. */
export function arc(a: Node, b: Node, h: number): Curve {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return curve([[a.x, a.y], [(a.x + b.x) / 2 - (dy / l) * h, (a.y + b.y) / 2 + (dx / l) * h], [b.x, b.y]], 48);
}
/** A point on a card's rim (`r` card radii out). */
export const edge = (c: Node, a: number, r = 1): [number, number] => [c.x + Math.cos(a) * RX * c.k * r, c.y + Math.sin(a) * RY * c.k * r];
/** A path that stays in view: out of the giver, along the open table beside the row (`sd` -1 above it, 1 below), into the ally. */
export function lane(S: Node, c: Node, sd: number, dep: number): Curve {
  const d = c.d, gap = Math.abs(c.x - S.x), q = Math.min(150, gap * 0.44), y = S.y + sd * (RY + dep);
  const from: [number, number][] = [[S.x + d * 22, S.y + sd * 78], [S.x + d * q * 0.42, S.y + sd * (RY + dep * 0.35)]];
  const to: [number, number][] = [[c.x - d * q * 0.42, c.y + sd * (RY + dep * 0.35)], [c.x - d * 22, c.y + sd * 78]];
  return curve([...from, ...(q < 110 ? [[(S.x + c.x) / 2, y] as [number, number]] : [[S.x + d * q, y], [c.x - d * q, y]] as [number, number][]), ...to], 72);
}
/** The angle on an ally's rim where a `lane` comes in. */
export const enter = (c: Node, sd: number): number => Math.atan2(sd * 1.1, -c.d * 0.8);
/** The side of the row the ally's lane runs along: they take turns, the open table first. */
export const laneSide = (X: Row, i: number): number => (i & 1 ? -X.ln : X.ln);
/** What a look works out once for a row, and again only when the row changes. */
export function perRow<T>(make: (X: Row) => T): (X: Row) => T {
  const kept = new WeakMap<Row, { key: number; v: T }>();
  return (X) => {
    let had = kept.get(X);
    if (!had || had.key !== X.key) { had = { key: X.key, v: make(X) }; kept.set(X, had); }
    return had.v;
  };
}
/** A clear swell of pearl light that leaves a card's rim, spreads a short way and is gone. */
export function pearl(e: Pen, b: number, c: Node, far: number, h: number): void {
  if (b < 0 || b > 470) return;
  const v = b / 470, k = c.k * 2, f = sst(0, 0.14, v) * (1 - sst(0.34, 1, v));
  e.q(K.PEARL_RING, c.x, c.y, RX * k, RY * k, 0, h * f, 0.8 * f, 0, 0.13 + c.i * 0.21, lerp(0.98, spread(far), eOut(v)), lerp(0.1275, 0.1955, v), b * 0.003);
}

export const sideOf = (X: Row, d: number): Node[] => X.T.filter((c) => c.d === d).sort((a, b) => a.gap - b.gap);
export const farOf = (L: readonly Node[]): number => L[L.length - 1]?.gap ?? 0;
