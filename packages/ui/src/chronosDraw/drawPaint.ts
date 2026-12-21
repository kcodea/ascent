/**
 * CHRONOS, DRAWING IN TIME (R-CHRONOS-DRAW-01, owner 2026-12-20): the picture alone, as a pure function of `t` (ms of the play's
 * own clock at 1x) and its plan. Nothing here knows about the game, the screen or the clock. Units: a card's frame is 190 wide.
 *
 * Everything lies on the table, under the cards, and stays soft: nothing darkens the board, nothing is drawn over a stat badge
 * (the light on the two cards themselves is `CutCard`, cut round their badges), the blue stays pale so it never reads as Ward.
 * His aura and its wisps belong to the TABLE: they are drawn where he rests, never where he sways to.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { DRAW, repeatAt, type DrawPlan } from './drawTiming';

const RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;

/** Kinds this effect's fuel adds (`timeFuel.ts`): a soft haze along a path, a fine shock ring, a gold spark. */
export const TK = { HAZE: 12, SHOCK: 16, GOLD: 18 } as const;

/** Where a card lies (its centre) and how big it is drawn, 1 = its usual size. */
export interface Spot { x: number; y: number; k: number }

// ───────────────────────────────────────────── Chronos ─────────────────────────────────────────────
/** How strongly he channels at `t`, 0 to 1: he rises into the first lead-in, holds through every repeat, lets go once. */
export function channelLevel(p: DrawPlan, t: number): number {
  const r = p.repeats[0];
  if (!r) return 0;
  const q = t - r.at, k = r.lead > 0 ? Math.min(1, r.lead / -DRAW.in) : 1, lq = q < 0 ? q / k : q;
  const rise = sst(DRAW.in, DRAW.in + 110, lq) * lerp(0.55, 1, sst(DRAW.in, 0, lq));
  return Math.max(0, rise * (1 - sst(p.release - 130, p.release + DRAW.fade, t)));
}

/** A slow, light sway: four or five a second, about two units. Never a fast buzz. */
export function sway(t: number, v: number): { x: number; y: number; rot: number } {
  return {
    x: v * (1.8 * Math.sin(t * 0.029) + 0.7 * Math.sin(t * 0.047 + 1)),
    y: v * (1.1 * Math.sin(t * 0.033 + 2) + 0.5 * Math.sin(t * 0.051)),
    rot: v * (0.008 * Math.sin(t * 0.025 + 0.5) + 0.003 * Math.sin(t * 0.041)),
  };
}

export interface ChronosPose { x: number; y: number; rot: number; s: number; flash: number; v: number }
/** His card at `t`: risen (bigger), swaying, softly lit, with a small swell as each repeat starts. */
export function chronosPose(p: DrawPlan, t: number, out: ChronosPose): ChronosPose {
  const v = channelLevel(p, t), at = repeatAt(p, t), beat = at && at.q >= 0 ? Math.exp(-at.q * 0.01) : 0, w = sway(t, v);
  out.v = v; out.x = w.x; out.y = w.y; out.rot = w.rot;
  out.s = 1 + 0.045 * v + 0.03 * beat * v;
  out.flash = v * (0.2 + 0.05 * Math.sin(t * 0.021)) + 0.22 * beat * v;
  return out;
}

// ───────────────────────────────────────────── the minion ─────────────────────────────────────────────
/** The minion his repeat goes through, `q` ms from its start (lead-in clock): a small dip and a flash on each step home. */
export function minionTick(q: number): { s: number; flash: number } {
  let s = 1, f = 0;
  DRAW.ticks.forEach((h, i) => {
    const b = q - h;
    if (b <= 0) return;
    const last = i === DRAW.ticks.length - 1;
    s *= 1 - (last ? 0.07 : 0.035) * Math.exp(-b * 0.02) * Math.cos(b * 0.03);
    f = Math.max(f, (last ? 0.75 : 0.35) * Math.exp(-b * 0.026));
  });
  return { s, flash: f > 0.02 ? f : 0 };
}

/** One faint second self: how far it stands off the minion (units, + = right), its size, alpha and heat, and how additive. */
export interface Self { dx: number; s: number; alpha: number; heat: number; add: number; seed: number }
/** The second selves at `q` (lead-in clock): four on each side slide out, then fold back home one after another. */
export function selvesAt(q: number, out: Self[], trails = true): Self[] {
  out.length = 0;
  if (q < DRAW.selves || q >= 0) return out;
  for (let k = 3; k >= 0; k--) {
    const home = DRAW.ticks[3 - k]!;
    if (q >= home) continue;
    const o = eOut(seg(q, DRAW.selves + k * 12, -270)), bk = eIn(seg(q, home - 60, home)), d = (50 + 46 * k) * o * (1 - bk);
    const alpha = (0.95 - 0.14 * k) * sst(DRAW.selves, -370, q), s = 1 - 0.04 * k;
    for (const side of [-1, 1]) {
      if (trails && bk > 0.05) for (let g = 1; g < 3; g++) out.push({ dx: side * (d + g * 24 * bk), s, alpha: alpha * 0.28, heat: 0.4, add: 0.8, seed: k * 0.2 + g });
      out.push({ dx: side * d, s, alpha, heat: 0.55 + 0.4 * bk, add: 0.45, seed: k * 0.2 });
    }
  }
  return out;
}

// ───────────────────────────────────────────── on the table ─────────────────────────────────────────────
const halo = (e: FireBuf, S: Spot, r: number, h: number, al: number, ad = 0.6): void =>
  e.q(K.GLOW, S.x, S.y, RX * r * S.k * 1.25, RY * r * S.k * 1.25, 0, h, al, ad);
/** A fine ring in the card's own shape, pushed out from under it. */
function pulse(e: FireBuf, b: number, S: Spot, far: number, ms: number, al: number, w = 0.05, heat = 0.7, seed = 0.1): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.9, far, u);
  e.q(TK.SHOCK, S.x, S.y, RX * S.k * r * 1.11, RY * S.k * r * 1.11, 0, heat, al * (1 - sst(0.35, 1, b / ms)), 0.4, seed, lerp(w * 1.5, w * 0.6, u), 0.3, b * 0.0002);
}
const edgeX = (S: Spot, a: number, r: number): number => S.x + Math.cos(a) * RX * S.k * r;
const edgeY = (S: Spot, a: number, r: number): number => S.y + Math.sin(a) * RY * S.k * r;

/** A few gold sparks off the rim as the last self comes home. */
function rimSparks(e: FireBuf, b: number, S: Spot, n: number, sd: number): void {
  if (b < 0) return;
  const far = 0.45, life = 120, m = Math.round(n * 0.75);
  for (let z = 0; z < m; z++) {
    const p = (b - 40 * R(z, sd + 4)) / (life * 0.6 + life * 1.3 * R(z, sd + 1));
    if (p <= 0 || p >= 1) continue;
    const a = ((z + R(z, sd) * 1.6) / m * 2 - 1) * PI, g = 0.35 + 0.9 * R(z, sd + 2), r = 1 + far * eOut(p) * g;
    e.q(TK.GOLD, edgeX(S, a, r), edgeY(S, a, r), (52 * g * (1 - p) + 5) * S.k, (1.6 + 2.4 * R(z, sd + 5)) * S.k * (1 - p * 0.5), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), 1 - p * 0.45, sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
}

/** The minion's part of one repeat, under it: a soft halo while its selves are out, and a ring on each step home. */
export function drawMinion(e: FireBuf, q: number, U: Spot): void {
  halo(e, U, 2.1, 0.32, 0.6 * sst(DRAW.selves, -300, q) * (1 - sst(-60, 0, q)));
  const n = DRAW.ticks.length;
  DRAW.ticks.forEach((h, k) => {
    const last = k === n - 1;
    pulse(e, q - h, U, 1.16 + 0.07 * k, last ? 170 : 150, last ? 0.95 : 0.7, 0.04, 0.7, k * 0.2);
    if (last) rimSparks(e, q - h, U, 12, 71);
  });
}

const PTS = new Float32Array(19 * 4), WIDE = new Float32Array(19 * 4);
/** His aura, on the table where he rests: two still halos, the light drawn in from all round, two rings closing in, and the one
 *  ring he lets out as he settles. `wisps`: how many curls of light (17, fewer on a phone). */
export function drawAura(e: FireBuf, p: DrawPlan, t: number, S: Spot, v: number, wisps = 17): void {
  if (v > 0.003) {
    const br = 1 + 0.05 * Math.sin(t * 0.0075);
    halo(e, S, 2.0 * br, 0.36, 0.42 * v);
    halo(e, S, 1.58, 0.5, 0.4 * v);
    halo(e, S, 1.26, 0.74, 0.38 * v);
    const N = 18;
    for (let k = 0; k < wisps; k++) {
      const L = 620 + 240 * R(k, 5), c0 = t / L + R(k, 6), n = Math.floor(c0), u = c0 - n;
      const a = (k / wisps + 0.13 * R(k + n * 17, 7)) * TAU, far = 1.42 + 0.24 * R(k + n * 11, 8), wd = 0.75 + 0.6 * R(k, 9);
      let m = 0;
      for (let i = 0; i <= N; i++) {
        const w = u * 1.55 - 0.66 * (1 - i / N);
        if (w < 0 || w > 1) continue;
        const ang = a + 1.25 * (1 - w) * (1 - w), r = lerp(far, 1, w * w * (3 - 2 * w));
        PTS[m * 4] = edgeX(S, ang, r); PTS[m * 4 + 1] = edgeY(S, ang, r); PTS[m * 4 + 3] = i / N;
        m++;
      }
      if (m < 5) continue;
      const al = v * sst(0, 0.28, u) * (1 - sst(0.66, 1, u));
      for (let i = 0; i < m; i++) {
        const taper = wd * (0.55 + 0.45 * Math.sin((PI * i) / (m - 1))) * S.k;
        WIDE[i * 4] = PTS[i * 4]!; WIDE[i * 4 + 1] = PTS[i * 4 + 1]!; WIDE[i * 4 + 3] = i / (m - 1);
        WIDE[i * 4 + 2] = 22 * taper; PTS[i * 4 + 2] = 14 * taper; PTS[i * 4 + 3] = i / (m - 1);
      }
      e.ribbon(TK.HAZE, WIDE, m, 0.46, 0.38 * al, 0.55, k * 0.13, 5, t * 0.0006);
      e.ribbon(TK.HAZE, PTS, m, 0.64, 0.28 * al, 0.5, k * 0.13 + 0.4, 5, t * 0.0008);
    }
    for (let k = 0; k < 2; k++) {
      const u = (((t / 620 + k * 0.5) % 1) + 1) % 1, r = lerp(1.36, 1.04, u) * 1.11;
      e.q(TK.SHOCK, S.x, S.y, RX * S.k * r, RY * S.k * r, 0, 0.5, 0.13 * v * sst(0, 0.35, u) * (1 - sst(0.7, 1, u)), 0.6, k * 0.3, 0.07, 0.2, 0);
    }
  }
  pulse(e, t - p.release + 60, S, 1.36, DRAW.ringMs, 0.36, 0.08, 0.6);
}
