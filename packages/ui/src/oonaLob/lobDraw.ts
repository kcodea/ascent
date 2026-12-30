/**
 * KING OONA'S BANANA, the picture (R-OONA-BANANA-01, "High Lob", owner 2026-12-30): the painted banana leaves the mouth of Oona's cannon,
 * tumbles end over end twice high over the row, and bursts on the Beast. Ported from the concept page the owner approved, number for number.
 *
 * Every picture is a pure function of time (ms at 1x), in BOARD UNITS (the game's own pixels at 1920 x 1080), so it runs, and is tested,
 * headless. `lobFx.ts` puts it on screen.
 */
import { R, TAU, clamp, in3, lerp, out3, sst } from '../heroAttack/paint/paintMath';

/** `hit` is also what the def's own timing says (`projectileImpactMs('oona-banana')`), which the number waits for: `lob.test.ts` pins the two. */
export const LOB = { hit: 700, end: 1460 } as const;
/** How wide a minion's frame is, in board units. */
export const FRAME_W = 174;
/** From the middle of a minion to the middle of its frame: the oval's sits a little higher, the Taunt shield's a little lower. */
export const frameDrop = (shield: boolean): number => (shield ? 4.3 : -5.8);

/** Layers, back to front. The first five lie on the table behind the cards, the rest over them. */
export const LAYER = { AURA: 0, SPLAT: 1, RING: 2, SHADE: 3, DROP: 4, PULP: 5, PUFF: 6, POP: 7, SHADOW: 8, TRAIL: 9, BANANA: 10 } as const;
/** Layers that add light; the others lie over what is behind them. */
export const ADDS: ReadonlySet<number> = new Set([LAYER.RING, LAYER.POP, LAYER.TRAIL]);
export type Pic = 'aura' | 'ring' | 'splat' | 'pulp' | 'drop' | 'puff' | 'blob' | 'glow' | 'core' | 'spark' | 'tumble';
/** `cell`: which picture of a sheet. `flip`: mirrored. */
export type Sink = (layer: number, pic: Pic, cell: number, x: number, y: number, w: number, h: number, rot: number, alpha: number, flip: boolean) => void;
export interface Pt { x: number; y: number }

const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));

// ───────────────────────────────────────────── the flight ────────────────────────────────
/** The mouth of the cannon Oona is painted with. It is part of the picture, so it is on the same side on both boards. */
export const muzzle = (o: Pt, k = 1): Pt => ({ x: o.x + 40 * k, y: o.y - 29 * k });
export const STEPS = 90;
const FLIPS = 2, LEAN = (-55 * Math.PI) / 180, SIZE = 92;
export interface LobPose { x: number; y: number; up: number; s: number; turn: number; rot: number }
/** Where the banana is `t` ms into its flight, how high, how big, and how far it has turned over itself. */
export function lobPose(t: number, m: Pt, to: Pt): LobPose {
  const u = clamp(t / LOB.hit), v = lerp(u, sst(0, 1, u), 0.35), up = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.92)), 0.85) || 0;
  const dir = to.x < m.x - 40 ? 1 : -1; // it always turns forward, the way it is going
  return {
    x: lerp(m.x, to.x, v), y: lerp(m.y, to.y, v), up,
    s: (1 + 0.78 * up) * lerp(0.42, 1, out3(seg(t, 0, 110))) * (1 - 0.12 * in3(seg(t, 600, LOB.hit))),
    turn: dir * u * FLIPS * TAU, rot: dir * (LEAN + 0.35 * (u - 0.5)),
  };
}
const stepOf = (turn: number): number => ((Math.round((turn / TAU) * STEPS) % STEPS) + STEPS) % STEPS;
const BLUR = 8, TRAIL = 22;

function drawFlight(q: Sink, t: number, m: Pt, to: Pt): void {
  const p = lobPose(t, m, to), z = SIZE * 1.167 * p.s, so = 9 + 40 * p.up, open = 0.42 + 0.58 * Math.abs(Math.cos(p.turn));
  // Its shadow stays on the table and slides away as it climbs, thin when the banana is edge on.
  q(LAYER.SHADOW, 'blob', 0, p.x + so * 0.55, p.y + so, z * 0.98 * open * (1 + 0.1 * p.up), z * 0.62, p.rot, 0.5 * (1 - 0.35 * p.up) * sst(0, 90, t), false);
  for (let k = TRAIL; k > 0; k--) {
    const at = t - k * 6.2;
    if (at < 6) continue;
    const b = lobPose(at, m, to), f = 1 - k / (TRAIL + 1), w = 46 * b.s * (0.25 + 0.75 * f);
    q(LAYER.TRAIL, 'glow', 0, b.x, b.y, w, w, 0, 0.13 * f * f + 0.015, false);
  }
  q(LAYER.TRAIL, 'glow', 0, p.x, p.y, z * 1.15, z * 1.15, 0, 0.22, false);
  // A shutter: a few moments of the same turn laid over each other, so a fast spin is smooth.
  for (let k = 0; k < BLUR; k++) {
    const b = lobPose(Math.max(0, t - (BLUR - 1 - k) * 0.9), m, to), w = SIZE * 1.167 * b.s;
    q(LAYER.BANANA, 'tumble', stepOf(b.turn), b.x, b.y, w, w, b.rot, Math.min(1, k ? 1.5 / (k + 1) : 1), false);
  }
}

// ───────────────────────────────────────────── at the cannon ─────────────────────────────
const BARREL = Math.atan2(-0.75, 0.8);
function drawLaunch(q: Sink, t: number, o: Pt): void {
  if (t > 520) return;
  const m = muzzle(o);
  for (let k = 0; k < 5; k++) {
    const p = t / (300 + 170 * R(k, 3));
    if (p >= 1) continue;
    const a = BARREL + (R(k, 4) - 0.5) * 1.5, r = 8 + 40 * out3(p) * (0.5 + 0.7 * R(k, 5)), z = (20 + 20 * R(k, 6)) * (0.55 + 0.75 * out3(p));
    q(LAYER.PUFF, 'puff', k % 4, m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, z, z, R(k, 7) * 6 + p * 0.7, 0.85 * sst(0, 0.08, p) * Math.pow(1 - p, 1.3), false);
  }
  const g = 92 * (1 + 0.3 * seg(t, 0, 120));
  q(LAYER.POP, 'glow', 0, m.x, m.y, g, g, 0, 0.9 * (1 - sst(0, 150, t)), false);
  q(LAYER.POP, 'core', 0, m.x, m.y, 46, 46, 0, 1 - sst(0, 90, t), false);
  for (let k = 0; k < 9; k++) {
    const p = t / (180 + 150 * R(k, 8));
    if (p >= 1) continue;
    const a = BARREL + (R(k, 9) - 0.5) * 1.7, r = 10 + 58 * out3(p) * (0.4 + 0.8 * R(k, 10));
    q(LAYER.POP, 'spark', 0, m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 26 * (1 - p) + 5, 4.2 * (1 - p * 0.6), a, 1 - p * p, false);
  }
}

// ───────────────────────────────────────────── on the Beast ──────────────────────────────
/** What spreads on the table under the card. `n`: which banana of this Beast's it is (each splat is a little bigger, and mirrored in turn). */
function drawUnder(q: Sink, b: number, at: Pt, n: number, shield: boolean): void {
  const big = 1 + 0.06 * Math.min(n, 4), flip = n % 2 === 1, set = shield ? 1 : 0, fy = at.y + frameDrop(shield), au = 550 * (1 + 0.1 * out3(seg(b, 0, 400)));
  q(LAYER.AURA, 'aura', set, at.x, fy, au, au, 0, 0.3 * sst(0, 25, b) * (1 - sst(100, 520, b)), false);
  const z = (lerp(120, 286, out3(seg(b, 0, 120))) * big + 10 * Math.sin(Math.PI * seg(b, 60, 220))) * (1 + 0.05 * seg(b, 120, 500));
  q(LAYER.SPLAT, 'splat', 0, at.x, at.y, z, z, 0, 1 - sst(260, 480, b), flip);
  for (const [from, far, al] of [[0, 1.36, 1], [90, 1.24, 0.45]] as const) {
    const p = (b - from) / 360;
    if (p < 0 || p > 1) continue;
    const r = 550 * lerp(0.98, far, out3(p));
    q(LAYER.RING, 'ring', set, at.x, fy, r, r, 0, al * 0.78 * (1 - sst(0.2, 1, p)), false);
  }
  for (let i = 0; i < 22; i++) {
    const p = b / (300 + 260 * R(i, 31 + n));
    if (p >= 1) continue;
    const a = ((i + 0.7 * R(i, 32 + n)) / 22) * TAU, r = lerp(52, (98 + 62 * R(i, 33 + n)) * big, out3(p)), s = (0.62 + 0.6 * R(i, 34 + n)) * (1 - 0.45 * p * p);
    const x = at.x + Math.cos(a) * r * 0.86, y = at.y + Math.sin(a) * r * 1.04, st = 1 + 0.5 * (1 - p) * (1 - p);
    q(LAYER.SHADE, 'blob', 0, x + 3, y + 6, 20 * s, 16 * s, 0, 0.3 * (1 - p), false);
    q(LAYER.DROP, 'drop', i % 16, x, y, 44 * s * st, 29 * s, a, 1 - sst(0.62, 1, p), false);
  }
}
/** The splat on the card itself (it clears from the middle outward, so the face is back in about a tenth of a second) and the gold round its rim. */
function drawOver(q: Sink, b: number, at: Pt, n: number, s: number, tilt: number): void {
  if (b <= 190) q(LAYER.PULP, 'pulp', Math.min(23, Math.floor(b / 8)), at.x, at.y, 172 * s, 172 * s, tilt, 1 - sst(120, 190, b), n % 2 === 1);
  for (let i = 0; i < 14; i++) {
    const p = (b - 40 - R(i, 41) * 150) / (300 + 260 * R(i, 42));
    if (p <= 0 || p >= 1) continue;
    const a = R(i, 43 + n) * TAU, r = 62 + 46 * out3(p) * (0.4 + 0.8 * R(i, 44)), z = (3 + 3.4 * R(i, 45)) * (1 - 0.5 * p), x = at.x + Math.cos(a) * r * 0.84, y = at.y + Math.sin(a) * r * 1.05;
    q(LAYER.POP, 'glow', 0, x, y, z * 4.4, z * 4.4, 0, 0.7 * (1 - p), false);
    q(LAYER.POP, 'core', 0, x, y, z * 1.9, z * 1.9, 0, 1 - p, false);
  }
}

// ───────────────────────────────────────────── what the two cards do ─────────────────────
export interface Kick { x: number; y: number; s: number; rot: number }
export const KICK_MS = 420, HIT_MS = 380;
/** Oona's card jolts back as the cannon goes off, away from the barrel, `t` ms after the shot. */
export function shotKick(t: number): Kick {
  const k = t < 0 ? 0 : Math.exp(-t * 0.0105) * Math.cos(t * 0.0165);
  return { x: -9 * k, y: 8 * k, s: 1 + 0.05 * k, rot: -0.055 * k };
}
export const shotFlash = (t: number): number => (t < 0 ? 0 : 0.2 * Math.exp(-t * 0.02));
/** The Beast squashes as the banana bursts, `b` ms after. `dir`: which side of Oona it is on. */
export function hitKick(b: number, dir: number): Kick {
  const e = b < 0 ? 0 : Math.exp(-b * 0.0115);
  return { x: 0, y: 0, s: 1 - 0.14 * e * Math.cos(b * 0.021), rot: dir * 0.035 * e * Math.sin(b * 0.03) };
}
export const hitFlash = (b: number): number => (b < 0 ? 0 : 0.6 * Math.exp(-b * 0.0165));

// ───────────────────────────────────────────── one whole banana ──────────────────────────
export interface Lob {
  /** The middle of Oona's card when she fired. */
  from: Pt;
  /** …and now (she may have moved since). */
  oona: Pt;
  /** The middle of the place the Beast is settling into, until the banana lands; then of the Beast itself. */
  to: Pt;
  /** The Beast's size and lean now (1 and 0 at rest). */
  s: number; tilt: number;
  /** Which banana this is on this Beast, 0 for the first. */
  n: number;
  /** The Beast has the Taunt shield. */
  shield: boolean;
}
export function drawLob(q: Sink, t: number, l: Lob): void {
  if (t < 0 || t >= LOB.end) return;
  drawLaunch(q, t, l.oona);
  if (t < LOB.hit) { drawFlight(q, t, muzzle(l.from), l.to); return; }
  drawUnder(q, t - LOB.hit, l.to, l.n, l.shield);
  drawOver(q, t - LOB.hit, l.to, l.n, l.s, l.tilt);
}
