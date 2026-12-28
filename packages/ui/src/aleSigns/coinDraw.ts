/**
 * GOLDEN ALE, "THE SIGN PAYS OUT", the picture (R-FX-GOLDEN-ALE-01). Owner 2026-12-27: *"i love E for gold"*.
 *
 * White froth pops where the Ale was cast and the sign on its mug pops out of it, spins like a flipped coin and lands. A gold ring rolls
 * out, and the sign splits into coins, one for each Gold, that fly to the Gold counter on trails of light. With no counter to fly to they
 * drift apart and melt.
 *
 * A pure function of time (ms from the cast, at 1x). Units: a minion is 190 wide, as in every sketch.
 */
import { type FireBuf, type Fuel, K, R, type Ramp, RAMP_STEP } from '../felFire/fireMesh';
import { eIn, eIO, eOut, glow, lerp, LINE, PI, put, seg, sst, TAU } from '../overflow/strokes';
import type { SignBuf } from './signMesh';

const ALE: Ramp = ['#4f2a04', '#c98a1c', '#f6bd3c', '#ffe9a0', '#ffffff'];
const FOAM: Ramp = ['#b07a3c', '#ecd0a0', '#fff2d8', '#fffaf0', '#ffffff'];
export const COIN_FUEL: Fuel = { ramp: ALE, ramps: [ALE, FOAM], dark: 'vec3(.05, .025, .03)', smoky: true };
export const COIN_RAMP = ALE;

/** `land`: the sign lands and splits. `first`: the first coin reaches the counter. `tail`: how long the last arrival's light lasts. */
export const COIN = { land: 300, first: 560, tail: 380, melted: 760 } as const;
/** The most coins one cast throws; past it a coin is worth more than one Gold. */
export const COINS_MAX = 8;

export const coinsFor = (gold: number): number => Math.max(0, Math.min(COINS_MAX, Math.floor(gold)));
/** When each coin lands: 80 ms apart for a plain Golden Ale, 60 for Edward's four, closer for more so that they never drag. */
export function coinHits(n: number): number[] {
  const step = n <= 2 ? 80 : n <= 4 ? 60 : 240 / (n - 1);
  return Array.from({ length: n }, (_, q) => COIN.first + step * q);
}
/** How much Gold each coin is worth: whole numbers that add up to `gold`. */
export function coinWorth(gold: number, n: number): number[] {
  return Array.from({ length: n }, (_, q) => Math.floor((gold * (q + 1)) / n) - Math.floor((gold * q) / n));
}

export interface Pt { x: number; y: number }
/** One cast: where, how many coins, and where the counter is (null = nowhere: they melt). `rx`: half the counter's width. */
export interface CoinCast { x: number; y: number; n: number; to: Pt | null; rx: number; seed: number }
export const coinEnd = (c: CoinCast): number => (c.to && c.n > 0 ? coinHits(c.n)[c.n - 1]! + COIN.tail : COIN.melted);

const eBack = (x: number): number => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

function shock(e: FireBuf, b: number, x: number, y: number, r0: number, r1: number, ms: number, al: number, w: number, trail: number, sq = 1): void {
  if (b < 0 || b >= ms) return;
  const p = b / ms, u = eOut(p), r = lerp(r0, r1, u) * 1.11;
  e.q(K.SHOCK, x, y, r, r * sq, 0, 0.7, al * (1 - sst(0.4, 1, p)), 0.4, 0.3, lerp(w * 1.6, w * 0.6, u), trail, b * 0.0002);
}
/** White beads thrown out of the mug, slowing down, each one popping. */
function froth(e: FireBuf, b: number, x: number, y: number, n: number, sd: number, far: number): void {
  for (let k = 0; k < n; k++) {
    const p = b / (430 * (0.5 + 0.6 * R(k, sd)));
    if (p < 0 || p >= 1) continue;
    const a = ((k + R(k, sd + 1)) / n) * TAU, d = far * eOut(p) * (0.25 + 0.9 * R(k, sd + 2)), r = (3 + 6.5 * R(k, sd + 3)) * sst(0, 0.12, p) * (1 + 0.35 * sst(0.8, 1, p)), al = 1 - sst(0.78, 1, p), bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d;
    e.q(K.GLOW, bx, by, r * 1.9, r * 1.9, 0, 0.92, 0.75 * al, 0.25, RAMP_STEP);
    e.q(K.GLOW, bx, by, r, r, 0, 1, al, 0.15, RAMP_STEP);
  }
}
function spray(e: FireBuf, b: number, x: number, y: number, n: number, sd: number, far: number, life: number): void {
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.55 + 0.6 * R(k, sd)));
    if (p < 0 || p >= 1) continue;
    const a = ((k + R(k, sd + 1)) / n) * TAU, d = far * eOut(p) * (0.3 + 0.8 * R(k, sd + 2)), z = (2 + 2.6 * R(k, sd + 3)) * (1 - 0.5 * p), v = 1 - p;
    e.q(K.SPARK, x + Math.cos(a) * d, y + Math.sin(a) * d, z * 1.8 + 16 * v * v, z, a, 0.55 + 0.4 * R(k, sd + 4), 1 - sst(0.55, 1, p), 0.35, k);
  }
}

/** A coin's way to the counter: four points and the smooth curve through them, bowed to the upper side, each coin its own bow. */
const W = new Float32Array(8), HERE = { x: 0, y: 0 };
function way(c: CoinCast, to: Pt, q: number): void {
  const dx = to.x - c.x, dy = to.y - c.y, l = Math.hypot(dx, dy) || 1, up = dx >= 0 ? -1 : 1, nx = (-dy / l) * up, ny = (dx / l) * up, odd = q % 2, pair = q >> 1;
  const a = (odd ? 8 : 86) - 34 * pair, b = (odd ? -34 : 62) - 30 * pair;
  W[0] = c.x + (odd ? 20 : -20); W[1] = c.y;
  W[2] = c.x + dx * 0.22 + nx * a; W[3] = c.y + dy * 0.22 + ny * a;
  W[4] = c.x + dx * 0.66 + nx * b; W[5] = c.y + dy * 0.52 + ny * b;
  const ex = to.x - W[4]!, ey = to.y - W[5]!, rim = (c.rx * 0.78) / (Math.hypot(ex, ey) || 1); // it lands on the counter's rim: the number stays clear
  W[6] = to.x - ex * rim; W[7] = to.y - ey * rim;
}
function onWay(u: number): Pt {
  const s = Math.min(1, Math.max(0, u)) * 3, k = Math.min(2, Math.floor(s)), f = s - k;
  for (let j = 0; j < 2; j++) {
    const a = W[Math.max(0, k - 1) * 2 + j]!, b = W[k * 2 + j]!, d = W[(k + 1) * 2 + j]!, e = W[Math.min(3, k + 2) * 2 + j]!;
    const v = 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f);
    if (j) HERE.y = v; else HERE.x = v;
  }
  return HERE;
}
const N = 32;
/** The soft gold light a coin leaves behind it, from the first point of `W` to the last. */
function trail(e: FireBuf, t: number, from: number, hit: number, len: number, sd: number): void {
  const hd = eIO(seg(t, from, hit)), tl = eIn(seg(t, from + 60, hit + 170)), w = 8;
  if (hd - tl < 0.02) return;
  const A = 0.9 * (1 - sst(hit + 40, hit + 170, t));
  for (let i = 0; i < N; i++) { const v = i / (N - 1), p = onWay(lerp(tl, hd, v)); put(LINE, i, p.x, p.y, w * 1.9 * Math.sin(PI * (0.04 + 0.9 * v)), v); }
  e.ribbon(K.WISP, LINE, N, 0.55, 0.8 * A, 0.2, sd, len * (hd - tl) * 0.012 + 0.5, t * 0.0015);
  for (let i = 0; i < N; i++) { const v = i / (N - 1); LINE[i * 4 + 2] = w * (0.1 + 0.9 * v) * Math.sqrt(Math.max(0, 1 - v ** 12)); }
  e.ribbon(K.THREAD, LINE, N, 0.72, A, 0.25, sd, 0.35, 0);
  if (hd < 1) { const p = onWay(hd); glow(e, p.x, p.y, w * 3, 0.6, 0.7 * A, 0.6); glow(e, p.x, p.y, w * 1.1, 1, A, 0.3); }
}

/** A sign and the light round it. The light goes under the minions with everything else; only the sign itself is over them. */
function sign(signs: SignBuf, under: FireBuf, x: number, y: number, z: number, t: number, alpha: number, sx: number, flash: number, gl: number, mist = 0): void {
  glow(under, x, y, z * 0.62, 0.42, gl * alpha * 0.7);
  signs.sign('mine', x, y, z, t, { alpha, sx, flash, mist });
}

/** One cast at `t`. `under`: the light, behind the minions. `signs`: the big sign and the coins, in front of them. */
export function drawCoins(signs: SignBuf, under: FireBuf, t: number, c: CoinCast, lite = false): void {
  if (t < 0) return;
  const { x, y, seed } = c, b = t - COIN.land, some = lite ? 0.5 : 1;
  // the mug: froth, a little gold, and the sign popping out of it, spinning a turn and a half toward you
  froth(under, t, x, y, Math.round(16 * some), 9 + seed, 90);
  spray(under, t, x, y, Math.round(16 * some), 5 + seed, 150, 430);
  if (t < COIN.land + 220) glow(under, x, y, 130, 0.45, 0.6 * (1 - sst(COIN.land, COIN.land + 220, t)));
  if (t < COIN.land + 50) {
    const s = seg(t, 90, COIN.land), turn = Math.cos(s * TAU * 1.5);
    sign(signs, under, x, y, 128 * Math.max(0, eBack(seg(t, 0, 120))) * (1 + 0.35 * Math.sin(PI * s)), t, 1 - sst(COIN.land, COIN.land + 50, t), turn, 0.4 * (1 - Math.abs(turn)), 0.55);
  }
  if (b > 0) { shock(under, b, x, y, 56, 150, 340, 0.9, 0.04, 0.2); spray(under, b, x, y, Math.round(22 * some), 71 + seed, 150, 430); }
  if (!c.to) { melt(signs, under, t, c); return; }
  const { to } = c, hits = coinHits(c.n), len = Math.hypot(to.x - x, to.y - y);
  for (let q = 0; q < c.n; q++) {
    const hit = hits[q]!, from = COIN.land + (c.n <= 4 ? 45 : 24) * q, u = seg(t, from, hit) ** 1.3;
    if (t > from && t < hit + 170) {
      way(c, to, q);
      trail(under, t, from, hit, len, 0.3 + q * 0.3);
      if (u < 1) { const p = onWay(u); sign(signs, under, p.x, p.y, lerp(74, 52, u) * sst(COIN.land, COIN.land + 50, t), t, 1 - 0.75 * sst(0.9, 1, u), Math.cos(u * TAU * 1.5), 0, 0.7); }
    }
    const w = t - hit;
    if (w > 0) { shock(under, w, to.x, to.y, c.rx * 0.62, c.rx * 1.7, 300, 0.7, 0.04, 0.15); spray(under, w, to.x, to.y, Math.round(16 * some), 80 + q + seed, c.rx + 30, 360); }
  }
  const last = hits.reduce((m, h) => (t >= h ? h : m), Infinity);
  if (t - last < 700 && last !== Infinity) glow(under, to.x, to.y, c.rx * 1.8, 0.6, 0.7 * Math.exp((last - t) * 0.008), 0.7);
}

/** Nowhere to go: the coins drift a little apart and loosen into light. */
function melt(signs: SignBuf, under: FireBuf, t: number, c: CoinCast): void {
  if (t <= COIN.land) return;
  for (let q = 0; q < c.n; q++) {
    const a = -PI / 2 + ((q + 0.5) / c.n - 0.5) * Math.min(TAU, 0.9 * c.n), u = eOut(seg(t, COIN.land, 640)), d = 78 * u, m = seg(t, 430 + 30 * (q % 4), COIN.melted);
    if (m < 1) sign(signs, under, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 66 * sst(COIN.land, COIN.land + 50, t), t, 1 - sst(0.7, 1, m), Math.cos(u * TAU * 0.5), 0, 0.7, m);
  }
}

/** How big the counter is `b` ms after a coin lands on it. */
export const counterKick = (b: number): number => (b < 0 ? 1 : 1 + 0.2 * Math.exp(-b * 0.012) * Math.cos(b * 0.018));
