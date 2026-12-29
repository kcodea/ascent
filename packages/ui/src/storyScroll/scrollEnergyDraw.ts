/**
 * THE PICKED SCROLL TURNS TO LIGHT, the picture (owner 2026-12-27: "the scroll should dissipate into energy and flow into fable after being
 * selected instead of the scroll dropping onto him"; R-FX-STORY-SCROLL-01). A bright edge climbs the paper; what it passes becomes gold light,
 * drifts for a moment and streams into Fable, whose card fills with it.
 *
 * A pure function of time and place. Units: a minion `UNIT` wide. The table rule: the light on Fable lies flat round his card.
 */
import { type FireBuf, type Fuel, K, R, type StripPoint } from '../felFire/fireMesh';
import { clamp, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';
import { PICK } from './scrollTimes';

export const SCROLL_FUEL: Fuel = { ramp: ['#3a1402', '#b8560a', '#ffb02c', '#ffe49a', '#fffdf2'], dark: 'vec3(.05, .025, .01)' };

export interface Pt { x: number; y: number }
/** The scroll's paper: its middle, width, top and height. */
export interface Paper { x: number; y: number; w: number; h: number }
export interface FableAt extends Pt { s: number }

/** How much of the paper is left, 1 to 0: the edge starts at the bottom. */
export const leftAt = (t: number): number => 1 - sst(PICK.burn, PICK.burnt, t);
/** When the edge reaches `v` of the way down the paper. */
const BURN = Array.from({ length: 41 }, (_, i) => PICK.burn + ((PICK.burnt - PICK.burn) * i) / 40);
export function burnsAt(v: number): number {
  for (const t of BURN) if (leftAt(t) <= v) return t;
  return PICK.burnt;
}

const N = 24, MOTES = 190, STREAMS = 7;
const wide: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const thin: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const P: Pt = { x: 0, y: 0 };
/** From (x, y) up a little, then over and down into Fable. `k` bows it to one side. */
function flow(x: number, y: number, c: Pt, k: number, u: number): void {
  const dx = c.x - x, dy = c.y - y, far = Math.hypot(dx, dy) || 1, v = 1 - u;
  const ax = x + dx * 0.12 - (dy / far) * k, ay = y + dy * 0.05 + (dx / far) * k - 40, bx = x + dx * 0.72 - (dy / far) * k * 0.7, by = y + dy * 0.6 + (dx / far) * k * 0.7;
  P.x = v * v * v * x + 3 * v * v * u * ax + 3 * v * u * u * bx + u * u * u * c.x;
  P.y = v * v * v * y + 3 * v * v * u * ay + 3 * v * u * u * by + u * u * u * c.y;
}
function strip(b: FireBuf, head: number, tail: number, w: number, al: number, sd: number, t: number, at: (u: number) => void): void {
  if (al <= 0.01 || head - tail < 0.01) return;
  for (let i = 0; i <= N; i++) {
    const v = i / N, a = wide[i]!, c = thin[i]!;
    at(lerp(tail, head, v));
    a[0] = c[0] = P.x; a[1] = c[1] = P.y; a[2] = w * Math.sin(Math.PI * (0.06 + 0.88 * v)) ** 0.8; c[2] = a[2] * 0.34;
    a[3] = 0.6; c[3] = 1; a[4] = c[4] = al * sst(0, 0.2, v) * sst(1, 0.86, v); a[5] = 0.3; c[5] = 0.12; a[6] = c[6] = v;
  }
  b.strip(wide, N + 1, sd, 1.6, t * 0.004, 0.2);
  b.strip(thin, N + 1, sd + 3, 2.2, t * 0.006, 0.15);
}

/** `under`: behind the cards. `over`: in front of everything. `c` null: he is not on the board, and the light just drifts away. */
export function drawScrollEnergy(under: FireBuf, over: FireBuf, t: number, p: Paper, c: FableAt | null): void {
  if (t < 0 || t > PICK.end) return;
  const left = leftAt(t), edge = p.y + p.h * left, goal: Pt = c ?? { x: p.x, y: p.y + p.h * 0.4 };
  if (t < PICK.burnt + 60) {
    // the paper fills with light, brightest at the edge that eats it
    const on = sst(0, PICK.burn + 60, t) * (1 - sst(PICK.burnt - 40, PICK.burnt + 60, t));
    over.q(K.GLOW, p.x, p.y + (p.h * left) / 2, p.w * 0.62, Math.max(24, p.h * left * 0.62), 0, 0.5, 0.34 * on, 0.5);
    const wave = (u: number): void => { P.x = p.x + (u - 0.5) * p.w * 1.02; P.y = edge + (Math.sin(u * 17 + t * 0.013) * 4 + Math.sin(u * 7.3 - t * 0.009) * 6) * sst(1, 0.9, left); };
    if (t > PICK.burn - 40) {
      over.q(K.GLOW, p.x, edge, p.w * 0.62, 46, 0, 0.55, 0.85 * on, 0.45);
      strip(over, 1, 0, 26, on, 5, t, wave);
      for (let k = 0; k < 12; k++) { // short licks of light off it
        const u = (k + 0.5) / 12, q = (t * 0.0042 + R(k, 3)) % 1;
        wave(u); over.q(K.GLOW, P.x + (R(k, 4) - 0.5) * 16, P.y - 20 * q, 17 * (1 - q * 0.5), 26 * (1 - q * 0.4), 0, 0.8, 0.55 * on * Math.sin(q * Math.PI), 0.35, k);
      }
    }
  }
  // the light that was the paper
  for (let k = 0; k < MOTES; k++) {
    const u = R(k, 11), v = (k + R(k, 12)) / MOTES, b = t - burnsAt(v) - 40 * R(k, 13), life = PICK.land + 170 * R(k, 14) - burnsAt(v);
    if (b < 0 || b > life) continue;
    const q = b / life, go = q ** (1.9 + 0.8 * R(k, 15)), side = (R(k, 16) * 2 - 1) * 90, loose = 34 * eOut(b / 260) * (1 - go);
    const x = p.x + (u - 0.5) * p.w * 0.94 + (R(k, 17) - 0.5) * 2 * loose, y = p.y + v * p.h + (R(k, 18) - 0.7) * 2 * loose;
    flow(x, y, goal, side, go); const X = P.x, Y = P.y;
    flow(x, y, goal, side, Math.max(0, go - 0.035)); const a = Math.atan2(Y - P.y, X - P.x), run = Math.hypot(X - P.x, Y - P.y);
    const z = (2.2 + 3.4 * R(k, 19) ** 2) * (1 - 0.35 * go), al = sst(0, 0.05, q) * (c ? 1 : 1 - sst(0.4, 0.9, q));
    over.q(K.GLOW, X, Y, z * 3.4, z * 3.4, 0, 0.55, 0.5 * al, 0.45, k);
    if (run > 5) over.q(K.SPARK, X, Y, z * 1.3 + run * 0.6, z * 0.9, a, 1, al, 0.35, k);
    else over.q(K.GLOW, X, Y, z * 1.3, z * 1.3, 0, 1, al, 0.3, k);
  }
  if (!c) return;
  // a few soft streams carry it over
  for (let k = 0; k < STREAMS; k++) {
    const v = (k + 0.5) / STREAMS, t0 = burnsAt(v) + 30, q = seg(t, t0, PICK.land + 90 * R(k, 23));
    if (q <= 0 || q >= 1) continue;
    const head = q ** 1.6, x = p.x + (R(k, 21) - 0.5) * p.w * 0.7, y = p.y + v * p.h, bow = (k % 2 ? 1 : -1) * (30 + 70 * R(k, 22));
    strip(over, head, Math.max(0, head - 0.38), 21, 0.72 * sst(0, 0.12, q) * sst(1, 0.86, q), 20 + k * 5, t, (u) => flow(x, y, goal, bow, u));
  }
  // Fable fills with it
  const s = c.s, fill = sst(PICK.first, PICK.land, t) * (1 - sst(PICK.land + 180, PICK.end, t)), b = t - PICK.land;
  if (fill > 0.01) {
    under.q(K.GLOW, c.x, c.y, 145 * s, 158 * s, 0, 0.5, 0.95 * fill, 0.4);
    over.q(K.GLOW, c.x, c.y, 58 * s, 70 * s, 0, 0.7, 0.4 * fill * (1 - sst(0, 220, b)), 0.4);
    ring(under, c, 15 * (0.6 + 0.4 * fill), fill, t, 0);
  }
  if (b >= 0) {
    const r = (130 + 80 * eOut(b / 280)) * s;
    under.q(K.STAR, c.x, c.y, r, r * 1.05, 0.4, 0.95, 0.95 * Math.exp(-b * 0.0095), 0.3, 6);
    over.q(K.GLOW, c.x, c.y, 62 * s, 74 * s, 0, 1, 0.6 * Math.exp(-b * 0.012), 0.4);
    const q = clamp(b / 420); if (q < 1) ring(under, c, 10 * (1 - q) + 2, 0.75 * (1 - q), t, 58 * eOut(q));
  }
}
const loop: StripPoint[] = Array.from({ length: 33 }, () => [0, 0, 0, 0, 0, 0, 0]);
function ring(b: FireBuf, c: FableAt, w: number, al: number, t: number, out: number): void {
  if (al <= 0.01) return;
  for (let i = 0; i <= 32; i++) {
    const a = loop[i]!, g = -Math.PI / 2 + (i / 32) * Math.PI * 2;
    a[0] = c.x + Math.cos(g) * (67 + out) * c.s; a[1] = c.y + Math.sin(g) * (80 + out) * c.s; a[2] = w * c.s; a[3] = 0.9; a[4] = al; a[5] = 0.12; a[6] = i / 32;
  }
  b.strip(loop, 33, 9, 1.6, t * 0.0025, 0.25);
}
