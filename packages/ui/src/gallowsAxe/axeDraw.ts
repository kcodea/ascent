/**
 * GALLOWS' AXE THROW, one frame of it (R-GALLOWS-AXE-01): worked out from the clock alone, on a card `AXE_CARD_W` wide. The axe is
 * drawn back, flies straight at its enemy turning end over end, sticks in with its blade buried, shakes, and goes up in smoke.
 */
import { K, R, THREAD_KIND, type FireBuf, type Fuel, type StripPoint } from '../felFire/fireMesh';
import { NO_SHINE, WHOLE, type AxeMesh } from './axeMesh';
import { AXE } from './axePlan';

export const AXE_CARD_W = 118;
/** Storm light: near black, violet, white. */
export const STORM: Fuel = { ramp: ['#0b0818', '#3b3466', '#8f86d8', '#dcd6ff', '#ffffff'], dark: 'vec3(.05, .025, .03)', own: THREAD_KIND };

const TAU = Math.PI * 2, D = Math.PI / 180;
/** The point of the picture he holds it by, and how much of the blade still shows once it is in. */
const GRIP = [0.68, 0.66] as const, BURY = 0.47, EDGE = 0.5 + BURY * Math.SQRT1_2;
const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, t: number): number => { const u = seg(t, a, b); return u * u * (3 - 2 * u); };
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const eOut = (u: number): number => 1 - Math.pow(1 - clamp(u), 3);
const bell = (t: number, a: number, b: number, c: number): number => (t < b ? sst(a, b, t) : 1 - sst(b, c, t));

export interface Pt { x: number; y: number }
/** A card's place this frame, in this effect's own units. */
export interface Spot extends Pt { s: number; tilt: number }

/** His own card leans back with the axe and snaps forward as it leaves. */
export const throwLean = (t: number): number => -0.1 * bell(t, 60, 250, AXE.throwAt) + 0.12 * bell(t, AXE.throwAt - 20, AXE.throwAt + 45, AXE.throwAt + 130);
export const LEAN_FROM = 60, LEAN_MS = AXE.throwAt + 130 - LEAN_FROM;
/** How the struck card takes it, `q` ms after the hit, driven the way (nx, ny) the axe was flying. */
export const JOLT_MS = 520;
export function jolt(q: number, nx: number, ny: number): { x: number; y: number; rot: number; s: number } {
  const k = Math.exp(-q * 0.0075);
  return { x: nx * 24 * k * Math.cos(q * 0.017), y: ny * 24 * k * Math.cos(q * 0.017), rot: 0.1 * k * Math.cos(q * 0.019), s: 1 - 0.1 * k * Math.cos(q * 0.021) };
}

/** One axe in the air. `S`: the thrower's card now, `A`: where it left the hand (null until it has), `T`: the struck card now. `up`: 1
 *  when it is thrown up the board, -1 down it. `t0`: when this throw's first frame was (a short swing starts part way in). */
export interface Throw { k: number; S: Spot; A: Pt | null; T: Spot; up: 1 | -1; t0: number; ward: boolean }

/** Where the hand holds it, drawn back. */
export function drawnAt(S: Pt, k: number, up: number, t: number, t0: number): Pt {
  const w = eOut(seg(t, t0, t0 + AXE.drawn - AXE.draw));
  return { x: S.x + lerp(26, 20 - 8 * k, w), y: S.y - up * lerp(10, 58 + 10 * k, w) };
}
/** Where it sticks: a little above the middle of the card, wherever the card has gone. */
export function sticksAt(T: Spot): Pt {
  const c = Math.cos(T.tilt) * T.s, s = Math.sin(T.tilt) * T.s;
  return { x: T.x + 24 * s, y: T.y - 24 * c };
}
const restAngle = (k: number): number => (31 - k * 8) * D;
interface Pose extends Pt { r: number; s: number; v: number }
/** The axe at time `z`: drawn back, then a straight line, turning end over end. */
export function axeAt(o: Throw, z: number, out: Pose): Pose {
  const rel = AXE.throwAt - o.k * AXE.second, spin = (o.k ? 1.5 : 2) * TAU, end = restAngle(o.k) + o.T.tilt, v = o.A ? seg(z, rel, AXE.hit) : 0, f = v * (0.82 + 0.18 * v);
  if (v <= 0 || !o.A) {
    const p = drawnAt(o.S, o.k, o.up, z, o.t0), w = eOut(seg(z, o.t0, o.t0 + AXE.drawn - AXE.draw));
    out.x = p.x; out.y = p.y; out.r = end - spin + lerp(30, -34, w) * D * (1 - 0.6 * seg(z, rel - 40, rel)); out.s = 0.86 + 0.14 * w; out.v = 0;
    return out;
  }
  const L = sticksAt(o.T), arc = Math.sin(v * Math.PI);
  out.x = lerp(o.A.x, L.x, f); out.y = lerp(o.A.y, L.y, f) - 16 * arc; out.r = end - spin * (1 - f) - 20 * D * (1 - v) * (1 - seg(v, 0, 0.3)); out.s = 1 + 0.22 * arc; out.v = v;
  return out;
}

const pose: Pose = { x: 0, y: 0, r: 0, s: 1, v: 0 }, ghost: Pose = { x: 0, y: 0, r: 0, s: 1, v: 0 };
const N = 26, tail: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]), core: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
/** The straight line it flew, burning out behind it. */
function comet(e: FireBuf, o: Throw, t: number): void {
  const rel = AXE.throwAt - o.k * AXE.second, head = seg(t, rel, AXE.hit), from = Math.max(0, head - 0.55), al = 0.75, w = 30;
  if (head - from < 0.015) return;
  for (let i = 0; i <= N; i++) {
    const v = i / N, p = axeAt(o, lerp(rel, AXE.hit, lerp(from, head, v)), ghost), q = tail[i]!, m = core[i]!;
    q[0] = p.x; q[1] = p.y; q[2] = w * (0.12 + 0.88 * Math.pow(v, 1.3)) * (1 - 0.35 * sst(0.9, 1, v)); q[3] = lerp(0.45, 1, v); q[4] = al * sst(0, 0.18, v); q[5] = lerp(0.5, 0.02, v); q[6] = v;
    m[0] = p.x; m[1] = p.y; m[2] = q[2] * 0.36; m[3] = 1; m[4] = q[4]; m[5] = q[5] * 0.6; m[6] = v;
  }
  e.strip(tail, N + 1, o.k * 5 + 3, 1.6, t * 0.004, 0.12);
  e.strip(core, N + 1, o.k * 5 + 6, 2.2, t * 0.006, 0.1);
}
/** Sparks that shoot out, slow down and shrink. */
function spray(e: FireBuf, t: number, x: number, y: number, n: number, sd: number, dir: number, cone: number, sp: number, life: number): void {
  for (let k = 0; k < n; k++) {
    const p = t / (life * (0.45 + 0.75 * R(k, sd)));
    if (p >= 1) continue;
    const a = dir + (R(k, sd + 1) * 2 - 1) * cone, s = sp * (0.25 + 0.95 * R(k, sd + 2)), q = Math.exp(-t * 0.0075), f = (1 - q) / 7.5, z = (2 + 3 * R(k, sd + 3)) * (1 - p * 0.6);
    e.q(K.SPARK, x + Math.cos(a) * s * f, y + Math.sin(a) * s * f, z * 1.6 + s * q * 0.026, z, a, 1 - p * 0.5, 1 - sst(0.6, 1, p), 0.35, k);
  }
}
function motes(e: FireBuf, t: number, x: number, y: number, n: number, sd: number, far: number): void {
  if (t < 0) return;
  for (let k = 0; k < n; k++) {
    const p = t / (620 * (0.5 + 0.5 * R(k, sd)));
    if (p >= 1) continue;
    const a = R(k, sd + 2) * TAU, r = far * eOut(p) * (0.25 + 0.9 * R(k, sd + 4)), z = (1.6 + 2.4 * R(k, sd + 5)) * (1 - p * 0.5), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
    e.q(K.GLOW, X, Y, z * 3.2, z * 3.2, 0, 0.5, 0.5 * (1 - p), 0.5, k);
    e.q(K.GLOW, X, Y, z * 1.4, z * 1.4, 0, 1, 1 - sst(0.5, 1, p), 0.3, k);
  }
}
const line = new Float32Array(13 * 4);
/** A thin crackling line from a to b. */
function bolt(e: FireBuf, ax: number, ay: number, bx: number, by: number, sd: number, t: number, al: number, w: number, bend: number): void {
  if (al <= 0.01) return;
  const s = (sd * 31 + Math.floor(t / 42)) % 997, dx = bx - ax, dy = by - ay;
  for (let i = 0; i <= 12; i++) {
    const v = i / 12, k = (R(i, s) - 0.5) * 2 * bend * Math.sin(v * Math.PI);
    line[i * 4] = ax + dx * v - dy * k; line[i * 4 + 1] = ay + dy * v + dx * k; line[i * 4 + 2] = w * (0.6 + 0.6 * R(i, s + 1)) * (1 - 0.75 * v); line[i * 4 + 3] = v;
  }
  e.ribbon(K.THREAD, line, 13, 1, al, 0.45, sd % 61, 1.2, t * 0.004);
}
function smoke(e: FireBuf, t: number, x: number, y: number, n: number, sd: number, r: number, life: number): void {
  if (t < 0) return;
  for (let k = 0; k < n; k++) {
    const p = t / (life * (0.6 + 0.6 * R(k, sd)));
    if (p >= 1) continue;
    const a = R(k, sd + 1) * TAU, d = r * (0.25 + 0.8 * R(k, sd + 2)) * (0.6 + 0.4 * eOut(p)), z = r * (0.55 + 0.5 * R(k, sd + 3)) * (0.6 + 0.7 * p), X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d * 0.85 - 34 * eOut(p);
    e.q(K.DARK, X, Y, z, z, 0, 0, 0.52 * (1 - p) * sst(0, 0.12, p), 0);
    e.q(K.SMOKE, X, Y, z, z, a, 0.55, 0.75 * (1 - p) * sst(0, 0.1, p), 0, (k * 3 + sd) % 61, 0.1 + 0.75 * p, 1, t * 0.0005);
  }
}

/** One axe at `t`: `low` lies under it, `over` on top. */
export function drawAxe(low: FireBuf, axe: AxeMesh, over: FireBuf, t: number, o: Throw): void {
  const size = o.k ? 172 : 190, rel = AXE.throwAt - o.k * AXE.second, q = t - AXE.hit;
  if (q < 0) {
    const P = axeAt(o, t, pose), inn = sst(o.t0, o.t0 + 80, t);
    low.q(K.DARK, P.x + 8, P.y + 22 + 30 * Math.sin(P.v * Math.PI), size * 0.5, size * 0.4, 0, 0, 0.6 * inn, 0);
    if (P.v > 0) {
      comet(low, o, t);
      for (let g = 4; g > 0; g--) { const G = axeAt(o, t - g * 13, ghost); if (G.v > 0) axe.pin(G.x, G.y, size * G.s, GRIP[0], GRIP[1], G.r, 0.34 - 0.07 * g, 0.55); }
    }
    axe.pin(P.x, P.y, size * P.s, GRIP[0], GRIP[1], P.r, inn, 0.6 * (1 - seg(t, o.t0 + 30, o.t0 + 200)) + (P.v > 0 ? 0.12 : 0), lerp(-0.4, 1.8, seg(t, 140, rel + 20)));
    return;
  }
  const c = sticksAt(o.T), A = o.A ?? o.S, dl = Math.hypot(o.T.x - A.x, o.T.y - A.y) || 1, nx = (o.T.x - A.x) / dl, ny = (o.T.y - A.y) / dl;
  const end = restAngle(o.k) + o.T.tilt, sl = end - Math.PI / 4;
  /** A Ward stops it dead: it never goes in, and is smoke at once. */
  const from = o.ward ? 0 : AXE.smoke - AXE.hit, gone = o.ward ? sst(30, 200, q) : sst(from, AXE.gone - AXE.hit, q);
  if (!o.ward) {
    const a = 1 - sst(480, 640, q), w = size * 0.27;
    low.q(K.GLOW, c.x, c.y, w * 1.5, w * 0.85, sl, 0.45, 0.55 * a * (0.55 + 0.45 * Math.exp(-q * 0.01)), 0.5);
    for (const d of [0, Math.PI]) {
      const X = c.x - Math.cos(sl + d) * w * 0.5, Y = c.y - Math.sin(sl + d) * w * 0.5;
      low.q(K.SPARK, X, Y, w * 0.75, 11, sl + d, 0.03, 0.95 * a, 0, 1);
      low.q(K.SPARK, X, Y + 2, w * 0.7, 4.5, sl + d, 1, (0.35 + 0.65 * sst(300, 470, q)) * a, 0.3, 1);
    }
  }
  for (let i = 0; i < 5; i++) {
    const g = sl + (i / 4 - 0.5) * 2.5 + (i % 2 ? Math.PI : 0), l = (34 + 34 * R(i, o.k + 3)) * eOut(q / 90);
    bolt(low, c.x + Math.cos(g) * 10, c.y + Math.sin(g) * 6, c.x + Math.cos(g) * l, c.y + Math.sin(g) * l, i * 7 + o.k, q, 1 - sst(110, 300, q), 9, 0.2);
  }
  if (gone < 1) {
    const shake = Math.exp(-q * 0.011) * Math.sin(q * 0.105) * 9 * D;
    axe.pin(c.x, c.y, size * (1 + 0.1 * Math.exp(-q * 0.03)), EDGE, EDGE, end + shake, 1 - gone, 0.6 * Math.exp(-q * 0.025) + (o.ward ? 0 : 0.35 * sst(270, 430, q)), NO_SHINE, o.ward ? WHOLE : BURY);
  }
  const sd = o.k * 9;
  spray(over, q, c.x, c.y, 30, sd + 4, Math.atan2(-ny, -nx), 1.15, 760, 400);
  spray(over, q, c.x, c.y, 12, sd + 7, Math.atan2(ny, nx), 0.7, 560, 320);
  motes(over, q - 10, c.x, c.y, 16, o.k + 61, 105);
  const s = q - from + (o.ward ? 0 : 60);
  if (s <= 0) return;
  // It goes up in smoke from the handle down.
  const hx = Math.cos(end - 135 * D), hy = Math.sin(end - 135 * D);
  for (let i = 0; i < 5; i++) smoke(over, s - (4 - i) * 34, c.x + hx * (i + 0.4) * 20, c.y + hy * (i + 0.4) * 20, 4, 40 + i * 7 + o.k * 3, 27, 380);
  for (let i = 0; i < 22; i++) {
    const z = (s - 20 - R(i, 14) * 150) / 360;
    if (z <= 0 || z >= 1) continue;
    const h = R(i, 15) * 98, w = 2 + 2.4 * R(i, 16);
    over.q(K.GLOW, c.x + hx * h + (R(i, 17) - 0.5) * 34, c.y + hy * h - 44 * eOut(z), w * 1.8, w * 1.8, 0, 0.95, 1 - z, 0.4, i);
  }
}
