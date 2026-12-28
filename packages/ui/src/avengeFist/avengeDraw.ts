/**
 * AN AVENGE, what it looks like (R-FX-AVENGE-FIST-01), as the approved sketch had it ("Fist, then Frame"): the fallen friend's light runs
 * low along the table in two twined threads and pours into the fist under the minion; the fist turns gold, swells toward you and slams
 * down; the landing sends light up both sides of the frame, and where the two meet the whole rim flares outward once. Pure: a time in,
 * pictures out. Units: a card's frame is 190 wide. What lies on the table goes on `under`; the threads, the fist's own glow and its
 * sparks go `over` the cards, on a surface that leaves out every Attack and Health.
 */
import type { Off } from '../cardCarry';
import { R } from '../felFire/fireMesh';
import { hot, punch, SET } from '../tribeBuff/tribeArt';
import { bump, curve, eIn, eIO, eOut, glow, halo, lerp, type Node, PI, pulse, rim, rimSparks, seg, sst, TAU } from '../tribeBuff/tribeKit';
import { type CardLight, K, type Pen } from '../tribeBuff/tribeMesh';
import { AVENGE } from './avengeTiming';

const { leave, arrive, slam: L, flare: H } = AVENGE;
/** The medallion from its card's middle, and how big it is, at the card's own size. */
export interface Gem { x: number; y: number; size: number }
/** Its size in the sketch, which every size below was drawn for. */
const FIST = 75;
/** Where a fallen friend stood. */
export interface Fallen { x: number; y: number; off?: Off }
/** `quiet`: reduced motion. `lite`: a phone. `al`: the whole of it fading as its minion leaves. */
export interface Look { quiet: boolean; lite: boolean; al: number }

const cool = (b: number, ms: number): number => 1 - sst(140, 140 + ms, b);
const swell = (t: number): number => sst(255, AVENGE.high, t) * (1 - eIn(seg(t, AVENGE.high, L)));

/** The fist: how large, how far it has left the table, how gold, how white. */
export function fistPose(t: number, quiet = false): { s: number; dy: number; gold: number; flash: number } {
  const k = t - L, b = t - H, up = quiet ? 0 : swell(t), o = sst(200, AVENGE.gold, t);
  return {
    s: 1 + 0.75 * up + (k >= 0 && !quiet ? -0.16 * Math.exp(-k * 0.012) * Math.cos(k * 0.03) : 0) + (b >= 0 && !quiet ? 0.14 * Math.exp(-b * 0.012) : 0),
    dy: -10 * up, gold: o * cool(b, 420), flash: Math.min(1, 0.35 * bump(t, 200, 310) + (k >= 0 ? 0.9 * Math.exp(-k * 0.014) : 0)) * 0.8,
  };
}
/** How the slam and then the flare move the card (scale, card units down the screen). Zero well before the fist is silver again. */
export const POSE_FROM = L, POSE_MS = 640;
export function cardPose(t: number): { s: number; y: number } {
  if (t < L || t >= L + POSE_MS) return { s: 1, y: 0 };
  return { s: punch(t - H, 0.07), y: 7 * Math.exp(-(t - L) * 0.014) * Math.cos((t - L) * 0.035) };
}
/** The card's own light as the rim flares. */
export function cardLight(l: CardLight, t: number, al: number): void { hot(l, t - H, 0.34 * al); }

/** The bright head of a thread with its tail, along `at`. */
function comet(e: Pen, at: (u: number) => readonly [number, number], u: number, k: number, al: number, sd: number, big: number): void {
  const a = Math.max(0, u - 0.55), w = 12 * k;
  if (u - a < 0.004 || al <= 0.01) return;
  e.start();
  for (let i = 0; i <= 24; i++) { const v = i / 24, p = at(lerp(a, u, v)); e.pt(p[0], p[1], w * (0.12 + 0.88 * v) * Math.sqrt(Math.max(0, 1 - v ** 14)), v); }
  e.thread(0.8, al, sd);
  const p = at(u);
  glow(e, p[0], p[1], w * 2.6 * big, 0.6, 0.8 * al, 0.8);
  glow(e, p[0], p[1], w * big, 1, al, 0.5);
}

/** One frame. `c`: the avenger; `D`: whoever it avenges (none: it starts at the fist). */
export function drawAvenge(under: Pen, over: Pen, t: number, c: Node, D: readonly Fallen[], g: Gem, look: Look): void {
  const { quiet, lite, al } = look, F = { x: c.x + g.x * c.k, y: c.y + g.y * c.k }, z = (g.size / FIST) * c.k, k = t - L, b = t - H;
  under.set = over.set = SET.gold;
  // ── the fallen friend's light, low along the near edge of the row
  if (!quiet && t > leave && t < 360) {
    const u = eIO(seg(t, leave, arrive)), a = al * (1 - sst(260, 350, t)) * (D.length > 1 ? 0.8 : 1);
    for (const d of D) {
      const to = Math.sign(d.x - c.x) || 1, Q = curve([[d.x, d.y + 40 * c.k], [d.x - to * 20 * c.k, F.y + 4], [lerp(d.x, c.x, 0.5), F.y + 10], [F.x + to * 52 * c.k, F.y + 3], [F.x, F.y]], 60);
      const m = Math.max(10, Math.round(Q.len / 28));
      over.buf.along(d.x < c.x ? [d, c] : [c, d]);
      for (const s of [-1, 1]) {
        comet(over, (v) => { const p = Q.at(v), i = v * m; return [p[0], p[1] + s * 12 * c.k * Math.sin(i * 1.05) * Math.sin(PI * v)]; }, u, c.k, a, 0.2 + s * 0.1, s > 0 ? 0.8 : 0.5);
      }
    }
  }
  // ── on the table: the landing, then the light climbing the frame
  under.on(c);
  const climb = quiet ? 0 : eIO(seg(t, L, H)), left = al * (1 - sst(H, H + 180, t));
  if (k >= 0 && !quiet) {
    glow(under, F.x, F.y, 125 * z, 0.55, 0.8 * al * Math.exp(-k * 0.008), 0.6);
    pulse(under, k, { ...c, x: F.x, y: F.y, k: 0.45 * z }, 2.3, 320, 0.6 * al, { w: 0.06, heat: 0.65 });
  }
  if (climb > 0.02 && left > 0) {
    for (const s of [-1, 1]) {
      const a = PI / 2 + s * climb * PI;
      rim(under, c, PI / 2 + s * Math.max(0, climb - 0.8) * PI * 0.5, a, 14 * c.k, 0.82, left, 0.3, 1.09);
      if (b < 0) {
        const x = c.x + Math.cos(a) * 81 * 1.09 * c.k, y = c.y + Math.sin(a) * 102 * 1.09 * c.k;
        glow(under, x, y, 34 * c.k, 0.7, 0.9 * al, 0.7);
        glow(under, x, y, 12 * c.k, 1, al, 0.4);
      }
    }
  }
  if (b < 0) halo(under, c, 1.35, 0.45, 0.45 * climb * al);
  if (b > -30) halo(under, c, 1.6, 0.5, 0.7 * al * Math.exp(-Math.max(0, b) * 0.008) * sst(-30, 0, b));
  if (b >= 0 && !quiet) {
    pulse(under, b, c, 1.65, 340, 0.6 * al, { w: 0.036, heat: 0.65 });
    if (!lite) rimSparks(under, b, c, 20, 140, 0.6, 230, 0.8, 1, 0.85 * al);
  }
  // ── round the fist, behind it
  over.on(c);
  glow(over, F.x, F.y, 64 * z, 0.7, 0.75 * al * sst(200, AVENGE.gold, t) * (1 - 0.45 * climb) * cool(b, 200), 0.7);
  if (k >= 0 && !quiet) {
    const n = lite ? 9 : 16;
    for (let i = 0; i < n; i++) {
      const p = k / (380 * (0.7 + 0.5 * R(i, 240)));
      if (p >= 1) continue;
      const a = ((i + 0.7 * R(i, 241)) / n) * TAU, len = 20 * (1 - p), r = 22 + 80 * eOut(p) * (0.5 + 0.7 * R(i, 242)) + len / 2;
      over.q(K.SPARK, F.x + Math.cos(a) * r * z, F.y + Math.sin(a) * r * z, len * 0.75 * z, 3.4 * z * (1 - p * 0.5), a, 0.85, al * (1 - p), 0.3, i);
    }
  }
}
