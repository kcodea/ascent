/**
 * SHARD STREAM, the picture (R-FX-CONSUME-SHARDS-01, owner 2026-12-18): what a Consume looks like. A pure function of time
 * (ms at 1x, 0 = the Consume fires), in CONCEPT PIXELS: the approved concept drew a minion frame `CARD_W` wide, and
 * `shardFx.ts` scales the whole picture to the real card.
 *
 * The eater CASTS it from where it sits: streaks of light feed a ball of energy in its chest while it rears back, it
 * lurches toward the meal, and on the frame the ball goes off the meal shatters. Each shard crumbles into mist, nearest the
 * eater first; the mist hovers, then streams into the eater along one curved swing. The last of it IS the hit: the number.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { SHARD } from './shardTiming';

/** A minion frame's width in the concept, and its Attack / Health badges from the card's centre. */
export const CARD_W = 190;
/** The concept's card picture: size in concept px, and how far its middle sits from the card's centre. */
export const PIC_W = 239, PIC_H = 285, PIC_X = 2, PIC_Y = 7;

const TAU = Math.PI * 2, RX = 90, RY = 108;
export interface Pt { x: number; y: number }

export { SHARD } from './shardTiming';
/** Inside the meal's own clock (the concept's first cut started here): everything on the meal runs CAST ms later. */
const CAST = 130, SQUEEZE = 90, CRUMBLE_FROM = 160, CRUMBLE_SPREAD = 80, CRUMBLE_MS = 130;

const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sst = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** A card cut into 18 triangles: corners and centre in concept px from the card's centre. Together they cover the picture. */
export interface Piece { v: readonly [Pt, Pt, Pt]; c: Pt }
export const PIECES: readonly Piece[] = (() => {
  const xs = [-122, -40, 40, 122], ys = [-146, -48, 48, 146], out: Piece[] = [];
  const V = (i: number, j: number): Pt => ({
    x: xs[i]! + (i % 3 ? (R(i * 5 + j, 1) - 0.5) * 30 : 0), y: ys[j]! + (j % 3 ? (R(i * 5 + j, 2) - 0.5) * 30 : 0),
  });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1);
    for (const v of ((i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) as [Pt, Pt, Pt][]) {
      out.push({ v, c: { x: (v[0].x + v[1].x + v[2].x) / 3, y: (v[0].y + v[1].y + v[2].y) / 3 } });
    }
  }
  return out;
})();
const N = PIECES.length;

/** One meal going to one eater. `n` = the unit vector from the meal to the eater; `order[piece]` = 0 for the piece nearest it. */
export interface Bite { M: Pt; E: Pt; nx: number; ny: number; i: number; meals: number; order: readonly number[] }
export function biteOf(M: Pt, E: Pt, i: number, meals: number): Bite {
  const dx = E.x - M.x, dy = E.y - M.y, l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l, order: number[] = [];
  PIECES.map((p, j) => ({ j, d: p.c.x * nx + p.c.y * ny })).sort((a, b) => b.d - a.d).forEach((p, rank) => { order[p.j] = rank; });
  return { M, E, nx, ny, i, meals, order };
}

// ───────────────────────────────────────────── the meal ─────────────────────────────────────────────
/** The whole card before it shatters: it quivers while the spell has hold of it, then squeezes. */
export function mealPose(t: number): { x: number; y: number; s: number; flash: number } {
  const g = t > SHARD.quiver ? sst(SHARD.quiver, SHARD.burst, t) : 0, q = clamp((t - CAST) / SQUEEZE);
  return { x: Math.sin(t * 0.19) * 3.5 * g, y: Math.cos(t * 0.16) * 2 * g, s: 1 - 0.07 * q ** 3, flash: 0.55 * sst(0, 1, q) };
}

/** When piece `j` starts to crumble, on the meal's own clock. */
const crumbleAt = (b: Bite, j: number): number => CRUMBLE_FROM + (CRUMBLE_SPREAD * b.order[j]!) / (N - 1);
/** Where piece `j` has drifted to since the burst: x, y, turn. Written into `at` (no allocation per frame). */
const at = { x: 0, y: 0, r: 0 };
function drift(q: number, j: number, b: Bite): void {
  const c = PIECES[j]!.c, a = Math.atan2(c.y, c.x) + (R(j, b.i + 80) - 0.5) * 0.6;
  const f = ((1 - Math.exp(-q * 0.009)) / 0.009) * (0.75 + 0.6 * R(j, 81)) * 0.12;
  at.x = b.M.x + c.x + Math.cos(a) * f; at.y = b.M.y + c.y + Math.sin(a) * f;
  at.r = (R(j, 82) - 0.5) * 7 * (1 - Math.exp(-q * 0.006));
}
export interface PiecePose { x: number; y: number; r: number; s: number; er: number; flash: number; /** See-through: 1 (or left out) is solid. */ a?: number }
/** Piece `j` at `t`, written into `out`; false when it is not on screen. */
export function piecePose(time: number, j: number, b: Bite, out: PiecePose): boolean {
  const t = time - CAST, s0 = crumbleAt(b, j);
  if (t < SQUEEZE || t >= s0 + CRUMBLE_MS) return false;
  drift(t - SQUEEZE, j, b);
  const u = seg(t, s0, s0 + CRUMBLE_MS), lean = 26 * u * u;
  out.x = at.x + b.nx * lean; out.y = at.y + b.ny * lean; out.r = at.r;
  out.s = 1 - 0.1 * u; out.er = u; out.flash = 0.22 * sst(0, 0.6, u);
  return true;
}

/** One bit of mist (or a spark): born on its shard, hangs for a moment, then is sucked in along the curve. */
const bit = { x: 0, y: 0, an: 0, ln: 0, u: 0 };
function mote(t: number, j: number, k: number, sd: number, b: Bite): boolean {
  const id = j * 31 + k, born = crumbleAt(b, j) + 15 + R(id, sd + b.i) * 70, u = (t - born) / (215 + 60 * R(id, sd + 1));
  if (u <= 0 || u >= 1) return false;
  drift(born - SQUEEZE, j, b);
  const px = at.x, py = at.y, oa = R(id, sd + 2) * TAU, or = 24 * Math.sqrt(R(id, sd + 3)), E = b.E;
  let x = 0, y = 0;
  for (const w of [u - 0.07, u]) {
    const v = clamp(w) ** 3.4, g = 1 - v, puff = 1 + 0.5 * eOut(clamp(w * 2));
    const x0 = px + Math.cos(oa) * or * puff, y0 = py + Math.sin(oa) * or * puff;
    const cx = x0 + (E.y - y0) * 0.3, cy = y0 - (E.x - x0) * 0.3;
    const X = g * g * x0 + 2 * v * g * cx + v * v * E.x, Y = g * g * y0 + 2 * v * g * cy + v * v * E.y;
    if (w === u) { bit.an = Math.atan2(Y - y, X - x); bit.ln = Math.hypot(X - x, Y - y); }
    x = X; y = Y;
  }
  bit.x = x; bit.y = y; bit.u = u;
  return true;
}

// ───────────────────────────────────────────── shared light ─────────────────────────────────────────────
/** A ring in the card's own oval, on the table, pushed out from its edge. */
function pulse(under: FireBuf, b: number, T: Pt, far: number, ms: number, al: number, w: number, sd: number): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.95, far, u);
  under.q(K.RING, T.x, T.y, RX * r * 1.22, RY * r * 1.22, 0, 0.66, al * (1 - sst(0.35, 1, u * 0.6 + (b / ms) * 0.4)), 0.5, sd, w, 0.3, b * 0.0005);
}
const glowU = (under: FireBuf, T: Pt, rx: number, ry: number, heat: number, a: number): void => under.q(K.GLOW, T.x, T.y, rx, ry, 0, heat, a, 0.8);

/** How much of the mist a play draws: all of it, or half (a phone, or a very big meal). */
export interface Density { mist: number; sparks: number }
export const FULL: Density = { mist: 6, sparks: 5 };
export const LIGHT: Density = { mist: 4, sparks: 2 };

/** Everything that is drawn for the meal: its burst, then its mist. */
export function drawMeal(over: FireBuf, under: FireBuf, time: number, b: Bite, density: Density = FULL): void {
  const t = time - CAST, q = t - SQUEEZE;
  if (q >= 0 && q < 300) {
    over.q(K.GLOW, b.M.x, b.M.y, 170, 200, 0, 0.7, 0.8 * Math.exp(-q * 0.012), 0.8);
    pulse(under, q, b.M, 1.45, 280, 0.6, 0.1, 40 + b.i);
    for (let k = 0; k < 20; k++) {
      const sd = 90 + b.i, L = 300 * (0.45 + 0.75 * R(k, sd)), p = q / L;
      if (p >= 1) continue;
      const a = (R(k, sd + 1) * 2 - 1) * Math.PI, s = 700 * (0.25 + 0.95 * R(k, sd + 2)), f = (1 - Math.exp(-q * 0.006)) / 6;
      const z = 0.9 * (2.2 + 3.2 * R(k, sd + 3)) * (1 - p * 0.6);
      over.q(K.SPARK, b.M.x + Math.cos(a) * s * f, b.M.y + Math.sin(a) * s * f, z * 1.6 + s * Math.exp(-q * 0.006) * 0.022, z, a, 1 - p * 0.55, sst(1, 0.6, p), 0.75, k);
    }
  }
  if (t < CRUMBLE_FROM || t >= SHARD.hit - CAST) return;
  const thin = b.meals > 2 ? 0.75 : 1;
  for (let j = 0; j < N; j++) {
    for (let k = 0; k < density.mist; k++) {
      if (!mote(t, j, k, 500, b)) continue;
      const z = (30 + 22 * R(j * 31 + k, 505)) * (0.5 + 0.6 * eOut(clamp(bit.u * 2.2))) * (1 - 0.55 * bit.u * bit.u);
      const al = sst(0, 0.18, bit.u) * (1 - sst(0.86, 1, bit.u)) * thin;
      over.q(K.MIST, bit.x, bit.y, z * 1.25 + bit.ln * 1.5, z * 1.1, bit.an, 0.4 + 0.2 * bit.u, 0.46 * al * (6 / density.mist) ** 0.5, 0.12, j * 6 + k + b.i * 7, 0, 1.6, t * 0.0004);
    }
    for (let k = 0; k < density.sparks; k++) {
      if (!mote(t, j, k, 520, b)) continue;
      over.q(K.SPARK, bit.x, bit.y, 6 + bit.ln * 0.95, 4, bit.an, 0.85, sst(0, 0.2, bit.u) * (1 - sst(0.9, 1, bit.u)), 0.6, k);
    }
  }
}

// ───────────────────────────────────────────── the eater ─────────────────────────────────────────────
/** One eater: where it sits, the way to its meals (a unit vector), and its number among this play's eaters. */
export interface Eater { E: Pt; lx: number; ly: number; i: number }
export function eaterOf(E: Pt, meals: readonly Bite[], i: number): Eater {
  let x = 0, y = 0;
  for (const b of meals) { x -= b.nx; y -= b.ny; }
  const l = Math.hypot(x, y) || 1;
  return { E, lx: x / l, ly: y / l, i };
}
const peak = (t: number): number => (t < SHARD.burst ? seg(t, 40, SHARD.burst) ** 2 : Math.exp(-(t - SHARD.burst) * 0.014));
/** How far the eater is leaning toward its meals (concept px), and how much it has grown: back while the power gathers, out on
 *  the burst, home before the mist lands. */
function lean(t: number): { d: number; s: number } {
  const rear = eIO(seg(t, 20, 155)), go = eOut(seg(t, 160, SHARD.burst + 10)), home = 1 - eIO(seg(t, SHARD.burst + 70, SHARD.burst + 260));
  return { d: lerp(-12 * rear, 32, go) * home, s: lerp(-0.05 * rear, 0.08, go) * home };
}
/** The eater's card at `t`: its offset and size, and how strongly it is lit, by which of the five colours. */
export function eaterPose(t: number, ea: Eater): { x: number; y: number; s: number; flash: number; tint: number } {
  if (t <= 0) return { x: 0, y: 0, s: 1, flash: 0, tint: 3 };
  let s = 1, flash = 0;
  const b = t - SHARD.hit;
  if (b >= 0) {
    s = 1 + 0.17 * Math.exp(-b * 0.0085) * Math.cos(b * 0.019);
    flash = 0.62 * Math.exp(-b * 0.024);
  } else {
    const u = t - CAST, g = sst(350, 570, u);
    s = 1 + 0.07 * g + 0.008 * g * Math.sin(u * 0.09);
    flash = 0.16 * g;
  }
  if (t > SHARD.burst + 300) return { x: 0, y: 0, s, flash, tint: b >= 0 ? 4 : 2 };
  const p = peak(t), o = lean(t), lit = 0.74 * (t < SHARD.burst ? p * p : Math.exp(-(t - SHARD.burst) * 0.011));
  return {
    x: ea.lx * o.d, y: ea.ly * o.d, s: s * (1 + 0.03 * p + o.s),
    flash: Math.max(flash, lit, t < SHARD.burst ? 0.24 * seg(t, 40, SHARD.burst) ** 1.5 : 0), tint: t < SHARD.burst - 25 ? 3 : 4,
  };
}

/** Everything that is drawn for the eater: the energy core, the spell going off, then the hit. */
export function drawEater(over: FireBuf, under: FireBuf, t: number, ea: Eater): void {
  const E = ea.E, B = SHARD.burst;
  if (t > 420 && t < SHARD.hit + 90) glowU(under, E, 165, 190, 0.5, 0.75 * sst(420, 710, t) * (1 - sst(SHARD.hit, SHARD.hit + 90, t)));
  // the hit: two rings out from its rim, sparks leaving the rim, embers hanging after
  const h = t - SHARD.hit;
  if (h >= 0 && t < SHARD.end) {
    pulse(under, h, E, 1.95, 330, 0.95, 0.13, 5 + ea.i);
    pulse(under, h - 85, E, 1.95 * 0.86, 330, 0.6, 0.09, 8 + ea.i);
    glowU(under, E, 180, 205, 0.5, 0.5 * Math.exp(-h * 0.009));
    for (let z = 0; z < 30 && h < 420; z++) {
      const a = (z / 30) * TAU + R(z, 40 + ea.i) * 0.3, p = h / (240 + 180 * R(z, 41));
      if (p >= 1) continue;
      const r = 1 + 0.75 * eOut(p) * (0.6 + 0.6 * R(z, 42));
      over.q(K.SPARK, E.x + Math.cos(a) * RX * r, E.y + Math.sin(a) * RY * r, 26 * (1 - p) + 5, 3.2 * (1 - p * 0.5), a, 1 - p * 0.4, sst(1, 0.5, p), 0.7, z);
    }
    for (let k = 0; k < 10; k++) {
      const sd = 60 + ea.i, p = (h - 30 - R(k, sd + 1) * 120) / (620 * (0.5 + 0.5 * R(k, sd)));
      if (p <= 0 || p >= 1) continue;
      const a = R(k, sd + 2) * TAU, e = 0.75 + 0.1 * R(k, sd + 3), r = 70 * eOut(p) * (0.4 + 0.8 * R(k, sd + 4)), z = (2 + 2.4 * R(k, sd + 5)) * (1 - p * 0.5);
      const x = E.x + Math.cos(a) * (RX * e + r), y = E.y + Math.sin(a) * (RY * e + r);
      over.q(K.GLOW, x, y, z * 3.4, z * 3.4, 0, 0.55, 0.5 * (1 - p), 1, k);
      over.q(K.GLOW, x, y, z * 1.5, z * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5, k);
    }
  }
  if (t < 0 || t > B + 320) return;
  glowU(under, E, 165, 190, 0.5, 0.5 * sst(0, 110, t) * (1 - sst(B + 90, B + 300, t)) + 0.4 * peak(t));
  if (t < B + 160) drawCore(over, t, ea);
  if (t >= B) {
    const f = Math.exp(-(t - B) * 0.013);
    glowU(under, E, 230, 260, 0.8, 0.95 * f);
    over.q(K.GLOW, E.x, E.y, 120, 140, 0, 0.72, 0.22 * f, 0.9);
  }
  pulse(under, t - B, E, 1.6, 280, 0.8, 0.1, 94 + ea.i);
}
/** The energy core: streaks of light pour into the eater's chest and a ball of energy swells there, then goes off. */
function drawCore(over: FireBuf, t: number, ea: Eater): void {
  const B = SHARD.burst, d = lean(t).d, X = ea.E.x + ea.lx * d, Y = ea.E.y + 6 + ea.ly * d;
  for (let z = 0; z < 54 && t < B; z++) {
    const c = (t - R(z, ea.i + 340) * 120) / (75 + 20 * R(z, 341));
    if (c <= 0 || c >= 1) continue;
    const a = (z / 54) * TAU + R(z, 342) * 0.5, r0 = 1.7 + 0.6 * R(z, 343), u = c ** 2.2;
    const x = X + Math.cos(a) * RX * r0 * (1 - u), y = Y + Math.sin(a) * RY * r0 * (1 - u);
    over.q(K.SPARK, x, y, 14 + 34 * c, 3.6, Math.atan2(Y - y, X - x), 0.9, sst(0, 0.25, c) * (1 - sst(0.9, 1, c)), 0.6, z);
  }
  const g = seg(t, 25, B), b = t - B, al = b < 0 ? sst(0, 0.2, g) : Math.exp(-b * 0.02);
  if (al <= 0.01) return;
  const sz = b < 0 ? lerp(4, 50, g ** 1.5) * (1 + 0.09 * Math.sin(t * 0.16)) : lerp(50, 150, eOut(clamp(b / 150)));
  over.q(K.GLOW, X, Y, sz * 2.1, sz * 2.1, 0, 0.55, 0.75 * al, 0.6);
  over.q(K.GLOW, X, Y, sz, sz, 0, 0.95, al, 0.5);
  if (b < 0) over.q(K.STAR, X, Y, sz * 1.5, sz * 1.5, t * 0.004, 1, 0.7 * al, 0.6, Math.floor(t / 45) + ea.i);
}
