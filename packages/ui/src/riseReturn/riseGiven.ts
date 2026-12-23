/**
 * GETTING RISE, the picture (R-FX-RISE-GIVEN-01): the owner's "Two Souls Set Out" (2026-12-22: "A for all 3 rise"). Two small souls
 * leave the giver together, weave round each other across the open lane between the rows, and at the card run round its rim until
 * they stand exactly where the two souls of the standing look are. What travels is what stays. Pure functions of time in CONCEPT
 * PIXELS (a minion frame is `CARD_W` wide), in the approved page's own numbers.
 *
 * `t` is ms at 1x since the souls left. The road and all it leaves behind lie UNDER the cards; only the run round the rim is over one.
 */
import { K, R, RAMP_STEP, type FireBuf } from '../felFire/fireMesh';
import { clamp, drawSoul, eIO, eOut, glow, halo, lerp, sst, VAPOR, type At } from './riseDraw';

/** Ms at 1x. `fly`: how long they travel, and when the look appears. `run`: how long they take to find their places. `dead`: how long
 *  the empty place of a dead giver gathers vapor first. `glow`: how early a living giver starts to let go. */
export const RISE_GIVEN = { fly: 380, run: 600, dead: 280, glow: 140, end: 2250 } as const;
const TAU = Math.PI * 2, PI = Math.PI;
/** The rim they meet, and the path the standing look's souls keep (`riseLook.mjs`), in rim radii. */
const E_IN = 1.14, E_ON = 0.97 - 0.075;
const mod = (a: number, m: number): number => ((a % m) + m) % m;
/** Up, down and up again: 0 at `a` and `b`, 1 between them. */
const bump = (x: number, a: number, b: number): number => Math.sin(PI * clamp((x - a) / (b - a)));

/** Where they leave from: a card (its middle), or a point (the pointer, the hero, a rune). */
export interface Giver extends At { card: boolean }
export interface Road { th: number; len: number; pts: Float32Array }
const N = 60;
/** The road from the giver to the receiver's rim. `dir`: which side the open lane is on (-1 above the receiver's row). It joins the rim
 *  going the way the souls turn, so nothing has to change direction. */
export function riseRoad(g: Giver, to: At, dir: -1 | 1): Road {
  const right = to.x > g.x, th = dir < 0 ? (right ? -1.13 : 0.26) : right ? PI + 0.26 : PI - 1.13;
  const ex = to.x + Math.cos(th) * 92 * E_IN, ey = to.y + 4 + Math.sin(th) * 112 * E_IN, tx = -Math.sin(th) * 92, ty = Math.cos(th) * 112, tl = Math.hypot(tx, ty);
  const a0 = dir < 0 ? (right ? -1.05 : 1.05 - PI) : right ? 1.05 : PI - 1.05, lane = to.y + dir * 176, h = Math.max(70, Math.min(260, Math.abs(to.x - g.x) * 0.42));
  const sx = g.card ? g.x + Math.cos(a0) * 92 : g.x + 30, sy = g.card ? g.y + 4 + Math.sin(a0) * 112 : g.y + dir * 62;
  const ax = lerp(sx, ex, 0.16), ay = lane + dir * (g.card ? 10 : 20), by0 = ey - (ty / tl) * h * 0.9;
  const bx = ex - (tx / tl) * h - (right ? 1 : -1) * h * 0.25, by = dir < 0 ? Math.max(by0, lane - 6) : Math.min(by0, lane + 6);
  // even steps along it: x, y, and the way across it
  const raw: number[] = [], len: number[] = [0];
  for (let i = 0; i <= N; i++) {
    const u = i / N, v = 1 - u, c0 = v * v * v, c1 = 3 * v * v * u, c2 = 3 * v * u * u, c3 = u * u * u;
    raw.push(c0 * sx + c1 * ax + c2 * bx + c3 * ex, c0 * sy + c1 * ay + c2 * by + c3 * ey);
    if (i > 0) len.push(len[i - 1]! + Math.hypot(raw[i * 2]! - raw[i * 2 - 2]!, raw[i * 2 + 1]! - raw[i * 2 - 1]!));
  }
  const L = len[N]!, pts = new Float32Array((N + 1) * 4);
  for (let i = 0, k = 1; i <= N; i++) {
    const s = (i / N) * L;
    while (k < N && len[k]! < s) k++;
    const f = (s - len[k - 1]!) / (len[k]! - len[k - 1]! || 1), o = k * 2, dx = raw[o]! - raw[o - 2]!, dy = raw[o + 1]! - raw[o - 1]!, l = Math.hypot(dx, dy) || 1;
    pts.set([lerp(raw[o - 2]!, raw[o]!, f), lerp(raw[o - 1]!, raw[o + 1]!, f), -dy / l, dx / l], i * 4);
  }
  return { th, len: L, pts };
}
/** They leave gently, cross fast, and are still moving when they meet the rim. */
const going = (s: number): number => { s = clamp(s); return lerp(s * s * (3 - 2 * s), s * s, 0.55) * 0.6 + s * 0.4 * lerp(s, 1, 0.35); };

/** One pair of souls on its way. */
export interface Souls {
  road: Road; giver: Giver;
  /** Where the receiver was when they left, and where it is now. */
  to: At; now: At;
  /** The giver has died: its empty place gathers vapor. `first`: these are the first to leave it. */
  dead: boolean; first: boolean;
  /** Which way the standing look's first soul points as they land, and how far it turns in a ms (at 1x). */
  phase: number; turn: number;
  hue: number; seed: number;
}
/** Where soul `j` is on the rim, `b` ms after it landed: fast, then slower, until it moves exactly as the standing look does. */
export function rimAngle(s: Souls, j: number, b: number): number {
  const D = RISE_GIVEN.run, { th } = s.road, end = s.phase + D * s.turn, S = 0.25 * PI + mod(end - th - 0.25 * PI, PI) + (j === 0 ? PI : 0);
  if (b >= D) return s.phase + b * s.turn + mod(th + S - end + PI, TAU) - PI;
  const left = (1 - clamp(b / D)) ** 2.6;
  return th + S - S * left - s.turn * (D - b) * (1 - left);
}
const rimRadius = (b: number): number => lerp(E_IN, E_ON, eIO(clamp(b / (RISE_GIVEN.run * 0.55))));

const P = { x: 0, y: 0, k: 0 }, Q = { x: 0, y: 0, k: 0 };
type Out = typeof P;
/** Soul `j` crossing. Both ends of the road move with what they are tied to. */
function onRoad(s: Souls, j: number, t: number, o: Out): boolean {
  const u = t / RISE_GIVEN.fly;
  if (u < 0 || u > 1) return false;
  const v = going(u), f = v * N, i = Math.min(N - 1, f | 0) * 4, w = f - i / 4, p = s.road.pts;
  const off = 15 * Math.sin(PI * Math.min(1, u * 1.02)) * Math.cos(u * 8.5 + j * PI);
  o.x = lerp(p[i]!, p[i + 4]!, w) + p[i + 2]! * off + (s.now.x - s.to.x) * v * v;
  o.y = lerp(p[i + 1]!, p[i + 5]!, w) + p[i + 3]! * off + (s.now.y - s.to.y) * v * v;
  o.k = sst(0, 0.1, u + 0.03);
  return true;
}
/** Soul `j` on the rim. */
function onRim(s: Souls, j: number, t: number, o: Out): boolean {
  const b = t - RISE_GIVEN.fly;
  if (b < 0) return false;
  const a = rimAngle(s, j, b), r = rimRadius(b);
  o.x = s.now.x + Math.cos(a) * 92 * r; o.y = s.now.y + 4 + Math.sin(a) * 112 * r;
  o.k = sst(0, 70, b + 20) * (1 - sst(RISE_GIVEN.run * 0.9, RISE_GIVEN.run * 1.25, b));
  return true;
}
/** The vapor a soul leaves: torn puffs that stay where they were left, spread and are gone. */
function vapor(f: FireBuf, sd: number, t: number, s: Souls, j: number, at: typeof onRoad, t0: number, t1: number, dt: number, life: number, al: number, size: number, spread: number, seed: number, tail: number, thin: number): void {
  for (let id = Math.ceil(Math.max(t0, t - life * 1.3) / dt); id * dt <= Math.min(t, t1); id++) {
    const p = (t - id * dt) / (life * (0.55 + 0.75 * R(id, seed)));
    if (p >= 1 || !at(s, j, id * dt, P)) continue;
    if (!at(s, j, id * dt - 6, Q)) { Q.x = P.x; Q.y = P.y; }
    const a = Math.atan2(P.y - Q.y, P.x - Q.x), o = (R(id, seed + 1) - 0.5) * 2 * (4 + spread * eOut(p)), x = P.x - Math.sin(a) * o, y = P.y + Math.cos(a) * o, w = size * (1.1 + R(id, seed + 2)) * (0.75 + eOut(p));
    const v = al * P.k * lerp(0.1, 1, clamp(Math.hypot(P.x - Q.x, P.y - Q.y) / 6)) * (0.14 + 0.5 * R(id, seed + 3) * (0.35 + 1.1 * R(id >> 3, seed + 6))) * sst(0, 0.1, p + 0.04) * (1 - p) ** tail * thin;
    f.q(VAPOR, x, y, w * (2.1 - 0.4 * p), w * (0.95 + 0.4 * p), a + (R(id, seed + 4) - 0.5) * (0.5 + 1.2 * p), 0.58, v, 0.55, sd + R(id, seed + 5), 0.55 * p, 1, p * 7 + id * 0.37);
    glow(f, sd, x, y, w * 1.8, w * 1.35, 0.46, v * 0.55, 0.55);
  }
}
/** The giver lets go of a little vapor. The empty place of a dead one gathers it first. */
function leave(f: FireBuf, sd: number, t: number, s: Souls, step: number): void {
  const g = s.giver;
  if (!s.dead) {
    const k = 0.55 * bump(t, -RISE_GIVEN.glow, 240);
    if (g.card) halo(f, sd, g, 1.22, 0.45, k, 0.55); else glow(f, sd, g.x, g.y, 118, 118, 0.5, k, 0.6);
    return;
  }
  const q = t + RISE_GIVEN.dead;
  if (!s.first || q <= 0 || t >= 200) return;
  const k = sst(0, 160, q) * (1 - sst(20, 200, t));
  halo(f, sd, g, 0.8, 0.5, 0.5 * k, 0.5);
  for (let z = 0; z < 22; z += step) {
    const p = (q - 120 * R(z, 51)) / 260;
    if (p <= 0 || p >= 1) continue;
    const a = (z / 22) * TAU + 1.1 * p, r = lerp(0.95, 0.22, eIO(p)), w = 20 * (1.2 - 0.5 * p);
    f.q(VAPOR, g.x + Math.cos(a) * 92 * r, g.y + 4 + Math.sin(a) * 112 * r, w * 2, w, a + 1.7, 0.62, 0.6 * Math.sin(PI * p), 0.5, sd + R(z, 52), 0.1, 1, p * 4 + z);
  }
}
/** A soft ring of vapor and one of light that grow together off the rim, and settle back onto it together. */
function swell(f: FireBuf, sd: number, b: number, c: At, step: number): void {
  if (b < 0 || b > 760) return;
  const p = b / 760, grow = 0.14 * Math.sin(PI * p ** 0.62) * (1 - 0.25 * p), fade = Math.sin(PI * p ** 0.55) ** 1.2;
  halo(f, sd, c, 1.18 + grow * 0.9, 0.45, 0.143 * bump(b, -60, 760), 0.5);
  for (let z = 0; z < 44; z += step) {
    const a = ((z + R(z, 71) * 0.8) / 44) * TAU + 0.1 * eOut(p), r = 1 + grow * (0.75 + 0.6 * R(z, 72)), x = c.x + Math.cos(a) * 92 * r, y = c.y + 4 + Math.sin(a) * 112 * r;
    const s = 17 * (1.1 + 0.9 * R(z, 73)) * (0.85 + 0.6 * p), v = 0.26 * (0.16 + 0.42 * R(z, 74)) * fade;
    f.q(VAPOR, x, y, s * 2.2, s * 1.05, Math.atan2(112 * Math.cos(a), -92 * Math.sin(a)), 0.58, v, 0.55, sd + R(z, 75), 0.45 * p, 1, p * 4 + z);
    glow(f, sd, x, y, s * 1.8, s * 1.8, 0.46, v * 0.6, 0.55);
  }
}
/** The whole of it, `t` ms after they left. `low` lies under the cards, `high` over the receiver. `seen`: less than 1 as it is called off. */
export function drawGiven(low: FireBuf, high: FireBuf, s: Souls, t: number, seen: number, lite: boolean): void {
  const sd = s.hue * RAMP_STEP, step = lite ? 2 : 1, b = t - RISE_GIVEN.fly, D = RISE_GIVEN.run, long = clamp(s.road.len / 600);
  if (t < 260) leave(low, sd, t, s, step);
  if (t >= 0) for (let j = 0; j < 2; j++) {
    vapor(low, sd, t, s, j, onRoad, 0, RISE_GIVEN.fly, 5 * step, 620, 0.6 * seen * Math.max(0.34, clamp(s.road.len / 720)), 12 * Math.max(0.72, long), 20 * Math.max(0.6, long), 11 + j * 5 + s.seed, 1.5, lite ? 1.4 : 1);
    if (b <= 0 && onRoad(s, j, t, P)) drawSoul(low, sd, P.x, P.y, P.k * seen, 0.85);
  }
  if (b < 0) return;
  swell(low, sd, b - 20, s.now, step);
  for (let j = 0; j < 2; j++) {
    vapor(high, sd, t, s, j, onRim, RISE_GIVEN.fly, RISE_GIVEN.fly + D * 1.25, 9 * step, 1150, 0.46 * seen, 14, 15, 31 + j * 7 + s.seed, 1.35, lite ? 1.4 : 1);
    const k = seen * sst(0, 60, b + 15) * (1 - 0.8 * sst(D * 0.45, D * 1.15, b)) * (1 - sst(D * 1.05, D * 1.7, b));
    if (k > 0.01 && onRim(s, j, t, P)) drawSoul(high, sd, P.x, P.y, k, 1);
  }
}
