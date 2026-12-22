/**
 * AN OVERFLOW CARD THAT PICKS A MINION OR TWO, OR ONLY ITSELF (R-OVERFLOW-PICKS-01, owner 2026-12-21: Bicycle Bob, Flowing Monk, and
 * "Itself only" for a card to come). The same magic and the same soft auras as Squatimus's, without his slam and his waves.
 *   pick  it rises a little and gives off a soft aura; a ribbon of the waves' light arcs over the OPEN TABLE to each minion it picked
 *         (never along the row), and that minion gives off the same aura as it lands.
 *   self  nothing leaves it: soft wisps wind in round it as it rises, and its own aura opens on the hit.
 * A pure function of `t` (ms at 1x from the leap). It all lies on the table, under the cards. Units: a card's frame is 190 wide.
 */
import { type Home, moved, span } from '../cardCarry';
import { type FireBuf, K, R } from '../felFire/fireMesh';
import type { OwnAura, Pick } from './payoff';
import { TOGETHER } from './payoff';
import { clamp, eIn, eIO, eOut, glow, halo, LINE, lerp, motes, PI, type Pt, pulse, put, rimSparks, RX, RY, seg, sst, TAU, WIDE, wisps } from './strokes';

/** How long a ribbon takes to get there, and how long an aura lasts. */
const FLIGHT = 175, AURA = 700;
export const PICK_TAIL = 900;
/** The wisps start to wind in this long before the hit. */
const GATHER = 190;

/** Squatimus's big soft aura, smaller: a wide ring, a soft one inside it, and a glow that opens and fades. */
function softAura(e: FireBuf, b: number, T: Pt, rings: number, al: number, far: number): void {
  if (b < 0 || b > AURA) return;
  const u = eOut(b / 420);
  halo(e, T, 1.3 + (far - 1.12) * u, 0.45, 0.6 * al * sst(0, 40, b) * (1 - sst(120, 520, b)));
  if (rings) pulse(e, b, T, far, 340, 0.62 * al);
  if (rings > 1) pulse(e, b - 80, T, far * 0.87, 320, 0.36 * al, 0.035);
}
/** The stats went up: a warm rim, a few sparks and motes. */
function landing(e: FireBuf, b: number, T: Pt, seed: number, sparks: number, curls: number, dust: number, al: number): void {
  if (b < 0 || b > PICK_TAIL) return;
  halo(e, T, 1.75, 0.42, 0.75 * al * Math.exp(-b * 0.009));
  rimSparks(e, b, T, sparks, 40 + seed, 0.95, 1);
  wisps(e, b, T, curls, 60 + seed, 0.8, al);
  motes(e, b - 30, T, dust, 80 + seed);
}

/** A smooth arc from one card to another over the open table, walked at an even pace. Built once a play. */
export interface Arc { xs: Float64Array; ys: Float64Array; len: Float64Array }
const SAMPLES = 48;
/** `inw`: toward the middle of the table (-1 for the bottom row). `room`: how much of the concept's gap between the rows there is. */
export function arcOver(x0: number, x1: number, y: number, inw: number, room: number): Arc {
  const xs = new Float64Array(SAMPLES + 1), ys = new Float64Array(SAMPLES + 1), len = new Float64Array(SAMPLES + 1);
  const mx = (x0 + x1) / 2, top = y + inw * (150 + 0.06 * Math.abs(x1 - x0)) * room;
  const spline = (a: number, b: number, c: number, d: number, f: number): number => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  for (let i = 0; i <= SAMPLES; i++) {
    const u = (i / SAMPLES) * 2, k = u < 1 ? 0 : 1, f = u - k;
    xs[i] = k ? spline(x0, mx, x1, x1, f) : spline(x0, x0, mx, x1, f);
    ys[i] = k ? spline(y, top, y, y, f) : spline(y, y, top, y, f);
    len[i] = i ? len[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!) : 0;
  }
  return { xs, ys, len };
}
const P = { x: 0, y: 0 };
export function onArc(a: Arc, u: number): Pt {
  const s = clamp(u) * a.len[SAMPLES]!;
  let i = 1;
  while (i < SAMPLES && a.len[i]! < s) i++;
  const f = (s - a.len[i - 1]!) / (a.len[i]! - a.len[i - 1]! || 1);
  P.x = lerp(a.xs[i - 1]!, a.xs[i]!, f); P.y = lerp(a.ys[i - 1]!, a.ys[i]!, f);
  return P;
}

const WIDTH = [44, 24, 24], HEAT = [0.72, 0.58, 0.52], ALPHA = [0.95, 0.6, 0.6], N = 26;
/** The ribbon: a soft body with a bright thread in it, its tail catching up after it lands. */
function ribbon(e: FireBuf, t: number, hit: number, arc: Arc, i: number, mix: number, from?: Home, to?: Home): void {
  const a = hit - FLIGHT, b = t - a;
  if (b < 0 || t > hit + 230) return;
  const hd = eIO(seg(t, a, hit)), tl = eIO(seg(t, a + 110, hit + 190)), al = mix * sst(0, 40, b) * (1 - sst(hit + 60 * mix, hit + 230 * mix, t));
  if (hd - tl < 0.01) return;
  // Each end stays on its own card, wherever the two of them are.
  const go = from && to && (moved(from.off) || moved(to.off)), at = (u: number): Pt => { const p = onArc(arc, u); return go ? span(from, to, sst(0.05, 0.95, u), p.x, p.y) : p; };
  for (let q = 0; q < 3; q++) {
    const side = q === 0 ? 0 : q === 1 ? -13 : 13;
    for (let j = 0; j <= N; j++) {
      const v = j / N, u = lerp(tl, hd, v), p0 = at(u - 0.02), px = p0.x, py = p0.y, p1 = at(u + 0.02), g = Math.atan2(p1.y - py, p1.x - px);
      const p = at(u), k = side * Math.sin(PI * v) + 5 * Math.sin(v * 7 + b * 0.02 + q * 2 + i) * (1 - v), w = mix * WIDTH[q]! * Math.sin(PI * (0.04 + 0.9 * v ** 1.5)) ** 0.8;
      const x = p.x - Math.sin(g) * k, y = p.y + Math.cos(g) * k;
      put(WIDE, j, x, y, w, v); put(LINE, j, x, y, w * 0.26, v);
    }
    e.ribbon(K.WISP, WIDE, N + 1, HEAT[q]!, ALPHA[q]! * al, 0.42, 0.21 * i + 0.33 * q, 2.6, b * 0.0016);
    if (!q) e.ribbon(K.THREAD, LINE, N + 1, 1, 0.7 * al, 0.25, 0.2 * i, 0.35, 0);
  }
  if (hd < 1) { const h = at(hd); glow(e, h.x, h.y, 62, 0.6, 0.7 * al); }
  for (let k = 0; k < 9; k++) { // sparks it leaves on the way
    const u = (k + 0.5) / 9, z = (t - (a + FLIGHT * u)) / (260 + 160 * R(k, i + 4));
    if (z <= 0 || z >= 1) continue;
    const g = at(eIO(u)), w = R(k, i + 6) * TAU, d = 26 * eOut(z), x = g.x + Math.cos(w) * d, y = g.y + Math.sin(w) * d, s = (2.6 + 2.6 * R(k, i + 8)) * (1 - 0.5 * z);
    glow(e, x, y, s * 2.8, 0.5, 0.4 * (1 - z));
    glow(e, x, y, s, 0.95, 0.9 * (1 - z), 0.45);
  }
}

/** The magic winding in round a card that only buffs itself. */
function windIn(e: FireBuf, b: number, T: Pt): void {
  if (b < -GATHER || b >= 60) return;
  const u = seg(b, -GATHER, 0), al = sst(0, 60, b + GATHER) * (1 - sst(-10, 60, b)), r0 = 1.62 - 0.6 * eIn(u);
  halo(e, T, 1.5 - 0.25 * u, 0.45, 0.55 * al * u);
  for (let k = 0; k < 5; k++) {
    for (let j = 0; j <= 14; j++) {
      const m = j / 14, a = (k / 5) * TAU + u * 2.1 + m * 1.35, r = (r0 + 0.16 * (1 - m)) * (1 - 0.05 * Math.sin(k * 2 + m * 3));
      put(WIDE, j, T.x + Math.cos(a) * RX * r * 1.02, T.y + Math.sin(a) * RY * r, 30 * Math.sin(PI * (0.04 + 0.92 * m)) * (1 - 0.25 * u), m);
    }
    e.ribbon(K.WISP, WIDE, 15, 0.6, 0.95 * al, 0.3, 0.13 * k, 1.6, b * 0.0014);
  }
}

/** One play's picks and own auras with their places on the row (`x`), worked out as it opens. */
export interface PickScene { y: number; shared: boolean; picks: (Pick & { x: number; arc: Arc; /** The two cards' slots, and where each is from it. */ a?: Home; b?: Home })[]; own: (OwnAura & { x: number; b?: Home })[] }
export const pickEnd = (s: PickScene): number => Math.max(0, ...s.picks.map((p) => p.hit + PICK_TAIL), ...s.own.map((o) => o.at + PICK_TAIL));
export function drawPicks(e: FireBuf, t: number, s: PickScene): void {
  s.own.forEach((o, i) => {
    const T = { x: o.x, y: s.y }, b = t - o.at;
    if (o.b) e.on(o.b);
    if (o.kind === 'self') {
      if (o.lead) windIn(e, b, T);
      softAura(e, b, T, o.rings, 1.1, 1.62);
      landing(e, b, T, i * 3, 9, 4, 6, 0.6);
    } else softAura(e, b, T, o.rings, 1, 1.55);
  });
  s.picks.forEach((p, i) => {
    e.free();
    ribbon(e, t, p.hit, p.arc, i, s.shared ? TOGETHER.ribbon : 1, p.a, p.b);
    if (p.b) e.on(p.b);
    const T = { x: p.x, y: s.y }, b = t - p.hit;
    softAura(e, b, T, p.rings, 1, 1.42);
    landing(e, b, T, i * 3, 6, 3, 4, 0.45);
  });
  e.free();
}
