/**
 * SHOP BUFFS in the Shop (R-SHOP-STIR-01, owner 2026-12-20): what one looks like. Two tendrils of purple mist leave the giver
 * (the pointer for a spell, just above the minion for a minion) in two directions, go round a Shop minion in opposite ways and
 * pull in; the minion's aura jumps out and one wide, faded ring rolls off its card. "Two Tendrils" is that for one minion, "A
 * Pair for Each" gives every minion in the Shop its own small pair.
 *
 * The picture alone, as a pure function of `t` (ms at 1x, 0 = the buff goes off). Units: a card's frame is 190 wide. Every path
 * is laid once (`buildStir`); a frame only samples it. Everything is drawn UNDER the cards, so no stat is ever covered.
 */
import { type Home, moved, span } from '../cardCarry';
import { type FireBuf, type Fuel, K, R } from '../felFire/fireMesh';
import { pairHitAt, PAIRS, TWIN } from './stirTiming';

/** The sketch's Demon purple, with the smoke shapes. */
export const STIR_PURPLE: Fuel = { ramp: ['#1c0533', '#6a1fb0', '#b15cf0', '#deb0ff', '#fbf3ff'], dark: 'vec3(.028, .008, .06)', smoky: true };

/** A card's frame width in this file's units. */
export const STIR_CARD_W = 190;
export const RX = 90, RY = 108;
export const PI = Math.PI, TAU = Math.PI * 2;

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const eIn = (x: number): number => x * x * x;
export const eOut = (x: number): number => 1 - (1 - x) ** 3;
export const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const bump = (t: number, a: number, b: number): number => Math.sin(PI * seg(t, a, b));

export interface Pt { x: number; y: number }
type Knot = readonly [number, number];

// ───────────────────────────────────────────── paths ─────────────────────────────────────────────

/** A smooth line through points (Catmull-Rom), kept at even lengths so a frame reads it with no search. */
export interface Track { len: number; n: number; xs: Float32Array; ys: Float32Array; /** How far along (0..1) knot `mark` is. */ mark: number }
export function track(P: readonly Knot[], n: number, mark = 0): Track {
  const q: Knot[] = [], m = P.length - 1;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * m, k = Math.min(m - 1, Math.floor(u)), f = u - k;
    const a = P[Math.max(0, k - 1)]!, b = P[k]!, c = P[k + 1]!, d = P[Math.min(m, k + 2)]!;
    const on = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f);
    q.push([on(0), on(1)]);
  }
  const L = [0];
  for (let i = 1; i <= n; i++) L.push(L[i - 1]! + Math.hypot(q[i]![0] - q[i - 1]![0], q[i]![1] - q[i - 1]![1]));
  const len = L[n]!, xs = new Float32Array(n + 1), ys = new Float32Array(n + 1);
  for (let i = 0, k = 1; i <= n; i++) {
    const s = (len * i) / n;
    while (k < n && L[k]! < s) k++;
    const f = (s - L[k - 1]!) / (L[k]! - L[k - 1]! || 1);
    xs[i] = lerp(q[k - 1]![0], q[k]![0], f); ys[i] = lerp(q[k - 1]![1], q[k]![1], f);
  }
  return { len, n, xs, ys, mark: L[Math.round((mark / m) * n)]! / (len || 1) };
}

// ───────────────────────────────────────────── the mist ─────────────────────────────────────────────

/** One frame's points of one ribbon: x, y, half width, how far along. */
const pts = new Float32Array(4 * 96);
const core = new Float32Array(4 * 96);

export const glow = (e: FireBuf, x: number, y: number, r: number, heat: number, al: number, add = 0.6, ry = r): void => e.q(K.GLOW, x, y, r, ry, 0, heat, al, add);
export const halo = (e: FireBuf, x: number, y: number, r: number, heat: number, al: number): void => e.q(K.GLOW, x, y, RX * r * 1.25, RY * r * 1.25, 0, heat, al, 0.6);
/** A soft puff of mist, stretched the way it moves. */
export const puffy = (e: FireBuf, x: number, y: number, z: number, an: number, ln: number, al: number, sd: number, t: number, h: number): void =>
  e.q(K.PUFF, x, y, (z + ln) * 1.5, z * 1.35, an, h - 0.06, Math.min(0.95, al * 1.25), 0.1, sd, 0.12, 1, t * 0.0003);
/** A shock in the card's own shape, pushed out from under it. */
export function pulse(e: FireBuf, b: number, x: number, y: number, k: number, far: number, ms: number, al: number, w: number, trail: number, heat: number): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.9, far, u) * k * 1.11;
  e.q(K.SHOCK, x, y, RX * r, RY * r, 0, heat, al * (1 - sst(0.35, 1, b / ms)), 0.4, 0.1, lerp(w * 1.5, w * 0.6, u), trail, b * 0.0002);
}
/** Glowing dust drifting off the rim. */
export function motes(e: FireBuf, b: number, cx: number, cy: number, n: number, sd: number, far: number, life: number, size: number, al = 1): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = (b - R(z, sd + 1) * 120) / (life * (0.5 + 0.5 * R(z, sd)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, sd + 2) * TAU, rim = 0.95 + 0.1 * R(z, sd + 3), r = far * eOut(p) * (0.4 + 0.8 * R(z, sd + 4)), s = size * (2 + 2.4 * R(z, sd + 5)) * (1 - p * 0.5);
    const x = cx + Math.cos(a) * (RX * rim + r), y = cy + Math.sin(a) * (RY * rim + r);
    glow(e, x, y, s * 3.4, 0.55, 0.5 * al * (1 - p), 1);
    glow(e, x, y, s * 1.5, 0.97 - p * 0.3, al * sst(1, 0.5, p), 0.5);
  }
}

/** One tendril: its path, how wide and how hot, and how it is dressed. */
export interface Tendril { P: Track; w: number; heat: number; sd: number; puff: number; n: number; al: number; /** It leaves this card, and from `P.mark` on it is round that one. */ from?: Home; to?: Home }
const STAYS: Home = { x: 0, y: 0 };
/** Draw a tendril from `tl` to `hd` (0..1 along its path): a soft body, a thin bright core and a glowing head. */
export function tendril(e: FireBuf, t: number, T: Tendril, tl: number, hd: number, al: number): void {
  if (hd - tl < 0.01 || al <= 0.01) return;
  const { P, w, heat, sd, puff, n } = T, from = T.from ?? STAYS, to = T.to ?? STAYS, go = moved(from.off) || moved(to.off);
  for (let j = 0; j <= n; j++) {
    const v = j / n, s = clamp(lerp(tl, hd, v)) * P.n, i = Math.min(P.n - 1, Math.floor(s)), f = s - i, o = j * 4;
    const half = w * Math.sin(PI * (0.05 + 0.86 * v)) ** 0.7;
    core[o] = pts[o] = lerp(P.xs[i]!, P.xs[i + 1]!, f) + 3 * Math.cos(j * 0.32 + t * 0.01 + sd);
    core[o + 1] = pts[o + 1] = lerp(P.ys[i]!, P.ys[i + 1]!, f) + 3 * Math.sin(j * 0.35 + t * 0.011 + sd);
    if (go) { const p = span(from, to, sst(0, P.mark, s / P.n), pts[o]!, pts[o + 1]!); core[o] = pts[o] = p.x; core[o + 1] = pts[o + 1] = p.y; }
    pts[o + 2] = half; core[o + 2] = half * 0.24;
    core[o + 3] = pts[o + 3] = v;
  }
  e.ribbon(K.WISP, pts, n + 1, heat, 0.95 * al, 0.2, sd * 0.2 + 0.1, P.len * (hd - tl) * 0.009 + 0.6, t * 0.0014);
  e.ribbon(K.THREAD, core, n + 1, 0.86, 0.8 * al, 0.25, sd * 0.3, 0.35, 0);
  for (let k = 0; k < puff; k++) {
    const o = Math.floor(((k + 0.5) / puff) * n) * 4;
    puffy(e, pts[o]! + (R(k, sd + 2) - 0.5) * w * 0.8, pts[o + 1]! + (R(k, sd + 3) - 0.5) * w * 0.8, w * 0.85, 0, 8, 0.24 * al, k + sd * 9, t, heat - 0.02);
  }
  const hx = pts[n * 4]!, hy = pts[n * 4 + 1]!;
  glow(e, hx, hy, w * 1.7, 0.6, 0.6 * al, 0.5);
  glow(e, hx, hy, w * 0.55, 0.95, 0.75 * al, 0.4);
}

/** A closed ring of mist in the shape of an oval, `z` times its size. */
export function mistRing(e: FireBuf, b: number, x: number, y: number, rx: number, ry: number, z: number, half: number, turn: number, freq: number, heat: number, al: number, sd: number): void {
  const n = 40;
  for (let j = 0; j <= n; j++) {
    const a = (j / n) * TAU, w = 1 + freq * Math.sin(a * 3 + turn + b * 0.004) + 0.02 * Math.sin(a * 7 - b * 0.006), o = j * 4;
    pts[o] = x + Math.cos(a) * rx * z * w; pts[o + 1] = y + Math.sin(a) * ry * z * w; pts[o + 2] = half; pts[o + 3] = j / n;
  }
  e.ribbon(K.WISP, pts, n + 1, heat, al, 0.12, sd, 7, b * 0.001);
}

// ───────────────────────────────────────────── one buff ─────────────────────────────────────────────

export interface Struck extends Home { hit: number }
interface Pair { T: Tendril; /** ms it is round its minion, and lands. */ round: number; hit: number; /** When its tail lets go, and how it follows. */ from: number; pow: number }
export interface Stir { all: boolean; from: Pt; /** The minion that gives it (its slot): the mist leaves with it. */ giver: Home; to: Struck[]; pairs: Pair[]; end: number }

const every4 = (lap: Knot[]): Knot[] => lap.filter((_, j) => j % 4 === 0);
/** Two tendrils round ONE minion: they leave about 45 degrees off the straight line, or by an upper and a lower lane when it is
 *  far along the row. */
function twin(G: Pt, c: Pt, seed = 0): Pair[] {
  const dx = c.x - G.x, wide = Math.abs(dx) > 200, A = Math.atan2(c.y - G.y, dx), D = Math.hypot(dx, c.y - G.y);
  const base = wide ? (dx > 0 ? PI * 0.66 : PI * 0.34) : A + PI, dl = wide ? 0.5 : 0.7, nx = -Math.sin(A), ny = Math.cos(A), bow = clamp(D * 0.2, 56, 74), s = Math.sign(dx);
  return [-1, 1].map((d) => {
    const out = d > 0 ? 1.36 : 1.17, lap: Knot[] = [];
    for (let j = 0; j <= 64; j++) {
      const v = j / 64, r = lerp(out, 1, v * v), a = base - d * (dl + 1.02 * v * TAU);
      lap.push([c.x + Math.cos(a) * RX * r * 1.05, c.y + Math.sin(a) * RY * r]);
    }
    const at = (v: number, k: number): Knot => [G.x + Math.cos(A) * D * v + nx * d * bow * k, G.y + Math.sin(A) * D * v + ny * d * bow * k];
    const lead: Knot[] = wide
      ? (ny * d < 0 ? [[G.x, G.y], [G.x + s * 34, c.y + 140], [G.x + dx * 0.34, c.y + 128], [c.x - s * 168, c.y + 116]] : [[G.x, G.y], [G.x + s * 48, c.y + 222], [G.x + dx * 0.42, c.y + 236], [c.x - s * 104, c.y + 202]])
      : [[G.x, G.y], at(0.12, 0.8), at(0.36, 1.25)];
    return { T: { P: track([...lead, ...every4(lap)], 150, lead.length), w: 33 * (d > 0 ? 1 : 0.86), heat: d > 0 ? 0.74 : 0.5, sd: (d > 0 ? 1 : 2) + seed, puff: 16, n: 54, al: d > 0 ? 1 : 0.92 }, round: TWIN.round, hit: TWIN.hit, from: 135, pow: 1.1 };
  });
}
/** A small pair for each minion: two thick tendrils leave, one for each half of the Shop, and fork under every minion. */
function forks(G: Pt, row: readonly Struck[], mid: number): Pair[] {
  const many = row.length > 5;
  return row.flatMap((c, i) => {
    const off = c.x - mid, centre = Math.abs(off) < 20;
    return [-1, 1].map((d) => {
      const sd = centre ? d : Math.sign(off), bx = c.x + (centre ? d * 20 : 0), by = c.y + RY * 1.36;
      const lead: Knot[] = [[G.x, G.y], [G.x + sd * 50, G.y - 24], [lerp(G.x + sd * 50, bx, 0.62), lerp(G.y - 24, by + 14, 0.75)], [bx - Math.sign(bx - G.x) * 34, by + 24]], lap: Knot[] = [];
      for (let j = 0; j <= 44; j++) {
        const v = j / 44, a = PI * 0.5 - d * (0.1 + 0.96 * v * TAU), q = lerp(d > 0 ? 1.3 : 1.16, 1, v * v);
        lap.push([c.x + Math.cos(a) * RX * q * 1.04, c.y + Math.sin(a) * RY * q]);
      }
      return { T: { P: track([...lead, ...every4(lap)], 110, lead.length), w: (many ? 19 : 22) * (d > 0 ? 1 : 0.86), heat: d > 0 ? 0.74 : 0.5, sd: (d > 0 ? 1 : 2) + i, puff: many ? 6 : 8, n: many ? 36 : 44, al: d > 0 ? 1 : 0.9 }, round: c.hit - 30, hit: c.hit, from: 110, pow: 1.15 };
    });
  });
}

/** Lay out a buff from `from` to the Shop minions at `row` (left to right). `all`: every minion of the Shop. `giver`: the minion it
 *  leaves. `hits`: when each is struck, where that has been told already. */
export function buildStir(from: Pt, row: readonly Home[], all: boolean, giver: Home = STAYS, hits?: readonly number[]): Stir {
  const mid = row.length ? (row[0]!.x + row[row.length - 1]!.x) / 2 : 0;
  const to: Struck[] = row.map((c, i) => ({ x: c.x, y: c.y, off: c.off, hit: hits?.[i] ?? (all ? pairHitAt(c.x - mid) : TWIN.hit) }));
  const pairs = all ? forks(from, to, mid) : to.flatMap((c, i) => twin(from, c, i * 3));
  pairs.forEach((p, i) => { p.T.from = giver; p.T.to = to[i >> 1]!; });
  return {
    all, from, giver, to, pairs,
    end: Math.max(0, ...to.map((c) => c.hit)) + PAIRS.end,
  };
}

/** What a minion does as it is struck: its aura jumps out, three wisps turn round it, and one wide, faded ring leaves the card. */
function struck(aura: FireBuf, ring: FireBuf, b: number, c: Pt, i: number, m: number): void {
  if (b < 0 || b > 720) return;
  const big = m === 1, { x, y } = c;
  if (b <= 700) {
    halo(aura, x, y, 1.42, 0.42, 0.54 * Math.exp(-b * 0.007));
    motes(aura, b, x, y, 4, 300 + i, 44, 460, 0.85, 0.765);
    const u = b / 420;
    if (u < 1) for (let a = 0; a < 3; a++) {
      const T0 = (a / 3) * TAU + i + 5.2 + b * 0.0042 * (1 - 0.4 * u);
      for (let j = 0; j <= 16; j++) {
        const v = j / 16, an = T0 - 1.25 * (1 - v), r = 1.03 + 0.13 * eOut(u) + 0.06 * (1 - v), o = j * 4;
        pts[o] = x + Math.cos(an) * RX * r; pts[o + 1] = y + Math.sin(an) * RY * r; pts[o + 2] = 17 * Math.sin(PI * (0.04 + 0.9 * v)); pts[o + 3] = v;
      }
      aura.ribbon(K.WISP, pts, 17, 0.55, 0.72 * (1 - u), 0.15, a * 0.3, 1.6, b * 0.001);
    }
  }
  halo(aura, x, y, 1.9, 0.5, 0.75 * m * Math.exp(-b * 0.0065));
  pulse(aura, b, x, y, 1, 1.42, 240, 0.75 * m, 0.055, 0.2, 0.7);
  const u = eOut(Math.min(1, b / 560)), f = 1 - sst(0.35, 1, b / 560), far = lerp(1, big ? 2.25 : 1.75, u);
  if (f > 0) for (const q of [0, 1]) mistRing(ring, b, x, y, RX, RY, far * (q ? 0.86 : 1), (q ? 30 : 24) * (0.6 + 0.6 * u), i, 0.035, q ? 0.5 : 0.62, (q ? 0.34 : 0.52) * m * f, 0.2 * i + q * 0.4);
  const n = big ? 11 : 6;
  for (let k = 0; k < n; k++) {
    const p = b / (420 + 120 * R(k, i + 3));
    if (p >= 1) continue;
    const a = ((k + 0.6 * R(k, i + 4)) / n) * TAU + b * 0.0012, r0 = 0.98 + 0.62 * eOut(p) * m;
    for (let j = 0; j <= 12; j++) {
      const v = j / 12, an = a + 0.55 * v * (k & 1 ? 1 : -1) * (1 + p), r = r0 - 0.05 + 0.4 * v * eOut(p), o = j * 4;
      pts[o] = x + Math.cos(an) * RX * r; pts[o + 1] = y + Math.sin(an) * RY * r; pts[o + 2] = 17 * Math.sin(PI * (0.04 + 0.9 * v)) * (1 - 0.4 * p); pts[o + 3] = v;
    }
    ring.ribbon(K.WISP, pts, 13, 0.56, 0.8 * m * (1 - p) * sst(0, 0.08, p), 0.16, R(k, i + 6), 1.7, b * 0.0011);
  }
  motes(ring, b, x, y, big ? 8 : 3, 620 + i, 78, 560, 0.95, 0.85 * m);
}

/** Everything one buff shows at `t`: the mist, and what leaves the minions it lands on (two buffers: a whole Shop fills them). */
export function drawStir(mist: FireBuf, aura: FireBuf, ring: FireBuf, t: number, s: Stir): void {
  if (t < 0 || t > s.end) return;
  mist.on(s.giver);
  glow(mist, s.from.x, s.from.y, 46, 0.55, 0.6 * sst(0, 50, t) * (1 - sst(90, 200, t)), 0.5);
  mist.free();
  for (const p of s.pairs) {
    const u = seg(t, 0, p.round), h = lerp(u, eIO(u), 0.5), tl = seg(t, p.from, p.hit) ** p.pow;
    const last = s.all ? 12 : 15, al = sst(0, 45, t) * (1 - sst(p.hit - last, p.hit + 36, t));
    tendril(mist, t, p.T, Math.min(tl, h - 0.02), h, al * p.T.al);
  }
  s.to.forEach((c, i) => { aura.on(c); ring.on(c); struck(aura, ring, t - c.hit, c, i, s.all ? 0.62 : 1); });
}

// ───────────────────────────────────────────── the cards ─────────────────────────────────────────────

export interface CardPose { s: number; flash: number; tint: number }
/** How long a struck card and the giver's card move for: a struck card draws a breath `BREATH_MS` before it is struck. */
export const BREATH_MS = 170, STRUCK_MS = BREATH_MS + 420, GIVER_MS = 240;
/** A struck Shop minion, `b` ms after the buff lands. */
export function struckPose(b: number): CardPose {
  const breath = 1 - 0.035 * bump(b, -BREATH_MS, 10);
  if (b < 0) return { s: breath, flash: 0, tint: 4 };
  return { s: breath * (1 - 0.055 * Math.exp(-b * 0.0115) * Math.cos(b * 0.021)), flash: 0.3 * (b < 50 ? 0.95 : 0.95 * Math.exp(-(b - 50) * 0.017)), tint: lerp(4, 1.3, sst(35, 120, b)) };
}
/** The minion that gives it, `t` ms into the buff: it lifts a little. `y` in units. */
export const giverPose = (t: number): { s: number; y: number } => ({ s: 1 + 0.06 * bump(t, 0, GIVER_MS), y: -7 * bump(t, 0, GIVER_MS) });
