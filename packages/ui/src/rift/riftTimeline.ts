import { RIFT_LINE, RIFT_X0, RIFT_X1 } from './riftShaders';

/**
 * THE FAILING SEAL, ON THE CLOCK. Pure functions of time, so a held clock holds the picture and any moment can be asked
 * for twice. `t` is seconds: -1 is 0:21 (the crack rips open), 0 is 0:20 (the gem starts to seal it), 14 is 0:06 (sealed),
 * 15 to 19 are the five ticks that rip it open again, 20 is 0:00 (it bursts open and stays open).
 */
export const T_RIPS = 15, T_ZERO = 20, T_START = -1, T_SEALED = 14;
const PUSHES = T_ZERO - T_RIPS;

/** The owner's locked settings (2026-12-30, 11:53 PM ET), with the softer version's own multipliers already folded in. */
export const LOOK = {
  strength: 0.84, beam: 0.42, corners: 1.15 * 0.7, reach: -9, focus: 17, thin: 1.45 * 0.8, torn: 1.6, thinRipple: 1.5, flow: 0.15,
  sway: 0.75, peakH: 0.45, peakN: 1.25, pulseWidth: 25, finalWidth: 44, rich: 1.2, edge: 0.7, deep: 1, stars: 1.15, tickPulse: 1.15,
  tickStep: 0.35 * 0.55, ripple: 1.1 * 0.35, wisp: 0.95 * 0.8, swirl: 0.55, surge: 0.35, sparks: 1.4 * 0.5,
} as const;

export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const smooth = (k: number): number => k * k * (3 - 2 * k);
export const out3 = (k: number): number => 1 - (1 - k) ** 3;
/** A fixed roll (0..1) for the i-th piece of a kind: the picture needs no random source, so a paused frame repeats. */
export const roll = (i: number, s = 0): number => { const v = Math.sin(i * 127.1 + s * 311.7 + 7.3) * 43758.5453; return v - Math.floor(v); };

/** Seconds left on the clock -> `t`. A normal turn is simply 20 - left. A turn too short to show 0:21 (`turnLength` under 21)
 *  opens the crack in its first second and seals faster; the last six seconds always run at the clock's own pace. */
export function riftTime(left: number, turnLength: number): number {
  const t = T_ZERO - left;
  if (turnLength >= 21 || left <= 6 || turnLength <= 8) return t;
  const gone = turnLength - left;
  return gone < 1 ? gone - 1 : (T_SEALED * (gone - 1)) / (turnLength - 1 - 6);
}

/** Where wound `n` tears, spread so each lands somewhere new. */
export const woundX = (n: number): number => RIFT_X0 + (RIFT_X1 - RIFT_X0) * (0.09 + 0.82 * ((0.36 + n * 0.618034) % 1));
/** Where the first crack starts. */
export const FIRST_X = 806;
/** A crack does not run evenly: it jumps, catches, and jumps again. */
export function jerk(f: number, sd = 5): number { let v = 0; for (let i = 0; i < 4; i++) v += smooth(clamp((f - (i * 0.22 + 0.1 * roll(i, sd))) / 0.1)) * [0.4, 0.25, 0.2, 0.15][i]!; return v; }
/** How open the rift is after `m` of the five pushes. The first one already forces it open. */
export const pushAt = (m: number): number => (m <= 0 ? 0 : lerp(0.28, 1, (m - 1) / (PUSHES - 1)));
/** The first rip gapes for a moment before it settles into the thin seam (`s` = seconds since it began). */
export const popIn = (s: number): number => 1 + 2.1 * smooth(clamp((s - 0.06) / 0.1)) * Math.exp(-Math.max(0, s - 0.16) * 5.5) + 0.22 * Math.exp(-s * 4) * Math.sin(s * 26);
/** 0:00: it snaps tight in 0.15 s, then is thrown open. Real seconds since zero -> seconds on the picture's own clock. */
export const SNAP_S = 0.15, BURST_Z = 0.36;
export const snapAt = (z: number): number => (z < SNAP_S ? (BURST_Z * z) / SNAP_S : z - SNAP_S + BURST_Z);

/** [where, how far it reaches to each side, how much wider it gapes than it will settle at] */
export type Wound = [number, number, number];
export function woundsAt(t: number): Wound[] {
  if (t < 0) { const s = t + 1 - 0.05; return s > 0 ? [[FIRST_X, 1250 * jerk(s / 0.34) - 40, 0]] : []; }
  if (t < T_RIPS || t >= T_ZERO) return [];
  const W: Wound[] = [], n = Math.min(PUSHES - 1, Math.floor(t - T_RIPS + 1e-6)), f = t - T_RIPS - n, go = (x: number): number => 1 - Math.exp(-Math.max(0, x) * 13);
  for (let i = 0; i <= n; i++) {
    const a = t - T_RIPS - i;
    let r = lerp(-60, 135 + 45 * roll(i, 72), go(a));
    for (let k = i + 1; k <= n; k++) r += (30 + 34 * roll(i + k * 7, 73)) * go(t - T_RIPS - k - 0.03); // the older rips spread on every tick
    if (n === PUSHES - 1) r = lerp(r, 900, 1 - Math.exp(-Math.max(0, f - 0.05) * 5)); // the last tick tears them all together
    W.push([woundX(i), r, a > 0 ? Math.exp(-a * 5.5) * smooth(clamp(a / 0.04)) : 0]);
  }
  return W;
}

export interface Cut {
  /** Where the beam meets the table, how strongly it shines (0..1), and how far it has pulled back into the gem. */
  land: number; on: number; rt: number;
  /** Left of this the seam is sealed. 0 = nothing is sealed any more. */
  sealed: number;
  /** How open the five pushes have forced it, 0..1. */
  wd: number;
  wounds: Wound[];
}
const XE = RIFT_X1 - 6;
export function cutAt(t: number): Cut {
  const st = clamp(t, 0, T_SEALED), s = Math.floor(st), f = st - s, k = clamp((s + lerp(f, 1 - (1 - f) ** 3.2, 0.6 * LOOK.tickStep)) / T_SEALED);
  const sealed = t < 0 ? 4000 : t >= T_ZERO ? 0 : lerp(RIFT_X0, XE + 60, k);
  const land = Math.min((t < 0 ? RIFT_X0 : sealed) + 20 - LOOK.reach, XE - 40);
  const on = t < -0.13 || t > T_RIPS - 0.5 ? 0 : smooth(clamp((t + 0.12) / 0.1)) * (1 - smooth(clamp((t - T_SEALED - 0.38) / 0.1)));
  let wd = 0;
  if (t >= T_ZERO) wd = 1;
  else if (t >= T_RIPS) { const n = Math.floor(t - T_RIPS + 1e-6), g = (t - T_RIPS + 1e-6) % 1; wd = lerp(pushAt(n), pushAt(n + 1), 1 - Math.exp(-Math.max(0, g - 0.1) * 10)); }
  return { land, on, rt: t > T_SEALED ? smooth(clamp((t - T_SEALED - 0.08) / 0.32)) : 0, sealed, wd, wounds: woundsAt(t) };
}

/** ENDING THE TURN EARLY: the same rift, played fast from wherever it is (`from`, on the picture's clock), `tau` real seconds
 *  after the press. It only ever opens further. About 0.9 s with no rift yet, 0.6 s from 0:12, 0.2 s from 0:02. */
export interface Rush { v: number; tot: number }
export function rushAt(from: number, tau: number): Rush {
  const f = Math.max(from, T_START), v0 = Math.max(f, 0), none = f < 0, ch = none ? 0.3 * clamp(-f, 0.25, 1) : 0;
  const rip = v0 < T_RIPS ? 0.12 + 0.22 * (1 - v0 / T_RIPS) : 0, w0 = Math.max(v0, T_RIPS), wide = 0.08 + 0.16 * (1 - (w0 - T_RIPS) / PUSHES), hold = 0.1, tot = ch + rip + wide + hold;
  let x = tau, v: number;
  if (x < ch) v = lerp(f, 0, x / ch);
  else if ((x -= ch) < rip) v = lerp(v0, T_RIPS, smooth(x / rip));
  else if ((x -= rip) < wide) v = lerp(w0, T_ZERO, (x / wide) ** 1.3);
  else if ((x -= wide) < hold) v = T_ZERO + (BURST_Z * x) / hold;
  else v = T_ZERO + BURST_Z + x - hold;
  return { v, tot };
}
/** What is open during that rush: a fresh tear through the middle, and every wound it already had, spreading. */
export function rushWounds(from: number, tau: number): Wound[] {
  const k = 1 - Math.exp(-tau * 9);
  return [[FIRST_X, lerp(-60, 420, jerk(tau / 0.22)) + 900 * smooth(clamp((tau - 0.1) / 0.22)), 0.8 * Math.exp(-tau * 6) * smooth(clamp(tau / 0.04))], ...woundsAt(Math.max(from, T_START)).map((w): Wound => [w[0], w[1] + 500 * k, 0])];
}

/** One instant, ready to draw. `hold` 0..1 = how far a paused clock has settled the light; `drift` = extra slow time. */
export interface Moment {
  t: number; now: number; T: number; P: number; act: number; beat: number; z: number; cut: Cut; hold: number;
  /** The tick being played: which one (0..4) and how far into its second. */
  push: { n: number; f: number } | null;
  rush: { from: number; tau: number; tot: number } | null;
}
export function momentAt(t: number, rush: { from: number; tau: number } | null = null, hold = 0, drift = 0): Moment {
  const r = rush ? rushAt(rush.from, rush.tau) : null, now = rush ? Math.max(rush.from, T_START) + rush.tau : t;
  const v = r ? r.v : t > T_ZERO ? T_ZERO + snapAt(t - T_ZERO) : t, P = clamp(v / 20), f = v - Math.floor(v), late = smooth(seg(v, 13, 17));
  const flow = (x: number, p: number): number => 30 + x + (2.4 * LOOK.surge * 20 * p ** 2.7) / 2.7 + (x > 20 ? (x - 20) * 2.4 * LOOK.surge : 0);
  const cut = cutAt(v), from = rush ? Math.max(rush.from, T_START) : 0;
  if (rush) { cut.on = 0; cut.sealed = v < T_ZERO ? cutAt(from).sealed || 4000 : 0; cut.wounds = v < T_ZERO ? rushWounds(from, rush.tau) : []; }
  return {
    t: v, now, P, act: P ** 1.7, z: Math.max(0, v - 20), cut, hold: rush ? 0 : hold,
    T: rush ? flow(from, clamp(from / 20)) + rush.tau * 2.2 + drift * 0.55 : flow(v, P) + drift * 0.55,
    beat: rush || !(v > 0.001 && v < 20) ? 0 : Math.exp(-f * 5) * lerp(0.35, 1, late) * Math.min(1, f * 25) * (1 - hold),
    push: !rush && v >= T_RIPS && v < T_ZERO ? { n: Math.floor(v - T_RIPS + 1e-6), f: (v - T_RIPS + 1e-6) % 1 } : null,
    rush: rush && r ? { from, tau: rush.tau, tot: r.tot } : null,
  };
}

/** The rings that run out across the table and bend it: [x, y, radius, strength, width], newest last. */
export function ringsAt(m: Moment): number[][] {
  const L: number[][] = [], t = m.t, q = 1 - m.hold;
  if (m.rush) { const a = m.rush.tau; if (a > 0 && a < 1) L.push([FIRST_X, RIFT_LINE, 8 + a * 700, 26 * (1 - a), 46]); }
  else {
    const a0 = t + 0.95;
    if (a0 > 0 && a0 < 0.95) for (const d of [-300, 0, 330]) L.push([FIRST_X + d, RIFT_LINE, 8 + a0 * 620, 24 * (1 - a0 / 0.95) * q, 46]);
    if (m.push) { const { n, f } = m.push; L.push([woundX(n), RIFT_LINE, 8 + f * 460, lerp(15, 27, n / 4) * (1 - f) ** 1.3 * q, 40]); }
    for (let s = Math.max(0, Math.floor(t) - 1); s <= Math.min(19, Math.floor(t)); s++) { const a = t - s, D = cutAt(s + 0.05); if (a < 1.2 && D.on > 0.1) L.push([D.land, RIFT_LINE, 8 + a * 420, (s === 0 ? 26 : 11) * (1 - a / 1.2) * q, s === 0 ? 46 : 30]); }
  }
  const a = t - 20.36;
  if (a > 0 && a < 1.5) { L.push([1591.6, 461.4, a * 1350, 69.6 * (1 - a / 1.5) ** 1.5, 105]); if (a > 0.16) L.push([1591.6, 461.4, (a - 0.16) * 1150, 36 * (1 - a / 1.5) ** 1.5, 60]); }
  return L.slice(-6);
}
