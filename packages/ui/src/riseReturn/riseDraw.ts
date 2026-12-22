/**
 * A RISE'S DEATH AND RETURN, the picture (R-FX-RISE-RETURN-01, owner 2026-12-22: "today amplified soft is great. let's build
 * that"). Pure functions of time in CONCEPT PIXELS (a minion frame is `CARD_W` wide), at the approved Soft strength.
 *
 *   BREAK   the card comes apart; its pieces drift out and hang there while mist pours out of it and turns round the slot
 *   GATHER  the mist, the pieces and a ghost of the painting are drawn back in, faster and faster
 *   LAND    the body is whole on the frame its beat starts: two rings of light, sparks and motes leave the card's rim
 *
 *   WAIT    its Echo summons first, or its place is taken (`drawWait`): the card melts at once and only its two souls stay
 *
 * Everything lies on the table UNDER the cards, so no neighbour, no number and no returned body is ever covered. The mist that
 * stands on the card before it dies is `scripts/kwfx/riseLook.mjs`: same colours.
 */
import { K, R, RAMP_STEP, type FireBuf, type Fuel, type Ramp } from '../felFire/fireMesh';
import type { RiseTint } from '@game/core';
import type { PiecePose } from '../shardStream/shardDraw';
import { PIECES } from '../shardStream/shardDraw';

/** Rise green, and the Risen Ancients' blue and red. The same three sets as the standing aura (kwfx.test.ts compares them). */
export const RISE_RAMPS: Readonly<Record<'green' | RiseTint, Ramp>> = {
  green: ['#01181c', '#06706c', '#1fd6b4', '#8dffe6', '#f2fffb'],
  blue: ['#040f33', '#0c4fc8', '#2f9dff', '#a8dcff', '#f6fbff'],
  red: ['#260305', '#981016', '#ff3a34', '#ffa88e', '#fff1ea'],
};
export type RiseHue = keyof typeof RISE_RAMPS;
export const RISE_HUES: readonly RiseHue[] = ['green', 'blue', 'red'];
const DARK = 'vec3(.01, .04, .045)';
/** VAPOR: the torn, lying puff of the standing look (p = how thin, , roll). The other smokes stand up or have an edge. */
export const VAPOR = 18;
const VAPOR_KIND = /* glsl */ `
  else if (k == ${VAPOR}) { float n = N(uv * .15 + s + vec2(-p.z * .012, 0.)).r * .68 + N(uv * .36 + s * 1.7 + vec2(-p.z * .02, p.z * .006)).r * .32, v = (1. - d) * 1.1 + (n - .5) * 1.9 - p.x * 1.2; a = smoothstep(.02, .95, v) * smoothstep(1., .55, d); c = ramp(h * .50 + .34 * v + .50 * (n - .5)); }`;
/** The mist: one program for all three colours. */
export const RISE_FUEL: Fuel = { ramp: RISE_RAMPS.green, ramps: RISE_HUES.map((h) => RISE_RAMPS[h]), dark: DARK, smoky: true, own: VAPOR_KIND };
/** The card's pieces, one program a colour. */
export const RISE_CARD: Readonly<Record<RiseHue, Fuel>> = { green: { ramp: RISE_RAMPS.green, dark: DARK }, blue: { ramp: RISE_RAMPS.blue, dark: DARK }, red: { ramp: RISE_RAMPS.red, dark: DARK } };

/** The approved strength: every light's alpha is multiplied by it. */
export const SOFT = 0.62;
/** Ms at 1x. `gather`: the mist starts home; `home`: the pieces do; both end on the landing. `land`: the light it leaves. */
export const RISE = { out: 360, gather: 380, home: 240, land: 760, /** Hangs this long at most when no return comes. */ hang: 6000, fade: 400, /** It cannot come back: all of it is gone by then. The first summon of an Echo is about 1040 ms in. */ leave: 900 } as const;

const TAU = Math.PI * 2, RX = 90, RY = 108;
export const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const sst = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;
export const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** How far the gather has got, 0 to 1. `left`: ms to the landing, null while nobody knows when it is; `span`: how long it was given. */
export const drawnIn = (left: number | null, span: number): number => (left === null ? 0 : eIn(clamp(1 - left / Math.max(1, Math.min(RISE.gather, span)))));
const homing = (left: number | null, span: number): number => (left === null ? 0 : eIn(clamp(1 - left / Math.max(1, Math.min(RISE.home, span)))));

/** Piece `j`, `b` ms after the break, from the card's centre. */
export function piecePose(j: number, b: number, left: number | null, span: number, seen: number, out: PiecePose): boolean {
  const c = PIECES[j]!.c, back = homing(left, span), v = eOut(clamp(b / RISE.out)) * (1 - back), k = 0.6 + 0.9 * R(j, 11);
  out.x = c.x + (c.x / 239) * 330 * v * k; out.y = c.y + (c.y / 285) * 330 * v * k;
  out.r = (R(j, 3) - 0.5) * (2.6 + b * 0.0004) * v;
  out.s = 1 - 0.25 * v; out.er = 0; out.flash = 0.75 * back;
  out.a = seen * lerp(1 - 0.45 * sst(200, 480, b), 1, back);
  return out.a > 0.01;
}
/** The ghost of the painting, forming in the mist. */
export const ghostPose = (b: number, w: number, seen: number): { s: number; a: number; flash: number } => ({ s: lerp(0.86, 1, w), a: 0.8 * SOFT * sst(120, 400, b) * seen * (1 - w * 0.4), flash: 0.55 + 0.35 * w });

export interface At { x: number; y: number }
export const glow = (f: FireBuf, sd: number, x: number, y: number, rx: number, ry: number, heat: number, a: number, add: number): void => f.q(K.GLOW, x, y, rx, ry, 0, heat, a, add, sd);
export const halo = (f: FireBuf, sd: number, c: At, r: number, heat: number, a: number, add = 0.6): void => glow(f, sd, c.x, c.y, RX * r * 1.25, RY * r * 1.25, heat, a, add);

/** The mist before the landing. `low` lies under the pieces, `high` over them. `t`: a clock that only turns. `seen`: 1, or less as it gives up. */
export function drawMist(low: FireBuf, high: FireBuf, c: At, b: number, w: number, hue: number, seen: number, lite: boolean): void {
  const sd = hue * RAMP_STEP, q = SOFT * seen, o = eOut(clamp(b / 260)), step = lite ? 2 : 1;
  halo(low, sd, c, lerp(1.5, 2.1, o) * (1 - 0.35 * w), 0.5, 0.8 * o * q);
  for (let z = 0; z < 22; z += step) {
    const L = 3600 + 1800 * R(z, 23), p = ((b * 1.6) / L + R(z, 21)) % 1, a = ((z + 0.7 * R(z, 22)) / 22) * TAU + 0.35 * p, r = 1 + 0.48 * p * (1 - w), s = (26 + 18 * R(z, 24)) * (1 + 0.5 * p);
    glow(low, sd, c.x + Math.cos(a) * 92 * r, c.y + 4 + Math.sin(a) * 112 * r, s, s, 0.5, 0.3 * o * (1 - w) * q * Math.sin(Math.PI * p), 0.3);
  }
  for (let z = 0; z < 20; z += step) {
    const a = (z / 20) * TAU + R(z, 31) * 0.5 + b * 0.0021 * (1 + R(z, 32)), r = lerp(10, 60 + 70 * R(z, 33), o) * (1 - w), s = (34 + 26 * R(z, 34)) * (1 - 0.4 * w);
    glow(high, sd, c.x + Math.cos(a) * r, c.y + 4 + Math.sin(a) * r * 1.2, s, s, 0.5 + 0.35 * w, 0.42 * o * q * (lite ? 1.5 : 1), 0.35);
  }
}
/** The last of the gather: the ring closes on the card and sparks run in to its middle. */
export function drawGather(high: FireBuf, c: At, left: number, span: number, w: number, hue: number, lite: boolean): void {
  const sd = hue * RAMP_STEP, k = lerp(1.5, 1, w) / 0.9;
  high.q(K.SHOCK, c.x + 1.3, c.y + 4.7, 75.7 * k, 98.4 * k, 0, 0.75, w * SOFT, 0.3, sd + 0.2, 0.05, 0.12, 0);
  const T = Math.min(RISE.gather + 60, span), t = T - left;
  for (let z = 0; z < (lite ? 12 : 28); z++) {
    const s = R(z, 5) * T * 0.45, g = clamp((t - s) / (T * (0.45 + 0.1 * R(z, 8))));
    if (g <= 0 || g >= 1) continue;
    const a = R(z, 6) * TAU + 0.6 * g, r = lerp(240 * (0.6 + 0.6 * R(z, 7)), 10, eIn(g));
    high.q(K.SPARK, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 8 + 30 * g, 3.2, a + Math.PI, 0.5 + 0.5 * g, sst(0, 0.25, g) * SOFT, 0.4, sd + z);
  }
}

// ───────────────────────────────── waiting for its own summons ─────────────────────────────────
/** What a waiting place knows. `leaves`: it cannot come back. `leans`: when (ms since the break) a minion appeared beside it, and on which side. */
export interface Wait { leaves: boolean; leans: { at: number; side: number }[] }
const FAR = 0.17, MELT = 110, GONE = 390;
/** Toward each minion as it appears, and back. */
export const leanOf = (w: Wait, b: number, px: number): number => {
  let s = 0;
  for (const l of w.leans) { const t = b - l.at; if (t > 0 && t < 620) s += l.side * px * sst(0, 130, t) * (1 - sst(200, 620, t)); }
  return s;
};
/** Piece `j` of a card that will wait: it opens a little and is mist by `GONE`, then forms again and closes on the landing. */
export function waitPiece(j: number, b: number, left: number | null, span: number, seen: number, out: PiecePose): boolean {
  const c = PIECES[j]!.c, back = homing(left, span), g = Math.min(RISE.gather, span), re = left === null ? 0 : sst(g, g * 0.32, left);
  const v = FAR * eOut(clamp(b / 300)) * (1 - back), k = (0.6 + 0.9 * R(j, 11)) * (re ? 1 : 1 - 0.5 * sst(MELT, GONE, b)), melt = re ? 0 : 1;
  out.x = c.x * (1 + 1.38 * v * k); out.y = c.y * (1 + 1.16 * v * k);
  out.r = (R(j, 3) - 0.5) * 0.55 * (v / FAR) * (1 - back);
  out.s = (1 - 0.1 * eOut(clamp(b / 120)) * (1 - back)) * (1 - 0.35 * melt * sst(MELT, GONE, b + 60 * R(j, 4) - 30)); out.er = 0;
  out.flash = Math.max(0.75 * back, 0.45 * melt * sst(40, GONE, b));
  out.a = seen * Math.max(re, 1 - sst(MELT + 60 * R(j, 5) - 30, GONE, b));
  return out.a > 0.01;
}
const SOUL = { x: 0, y: 0 }, WAS = { x: 0, y: 0 };
/** Where soul `k` was, `t` ms after the break, about the place. */
function soulAt(w: Wait, k: number, t: number, end: number, g: number, o: At): void {
  const h = eIn(clamp(1 - (end - t) / g)), r = lerp(0.895, 0.4, eIO(clamp((t - 30) / 430))) * (w.leaves ? 1 + 1.5 * sst(420, 860, t) : 1) * (1 - 0.8 * h), a = 1.36 + t * 0.005 + 1.8 * eIO(clamp(t / 500)) + 3 * h + k * Math.PI;
  o.x = leanOf(w, t, 20) + Math.cos(a) * 92 * r; o.y = 4 + Math.sin(a) * 112 * r;
}
/** The place while it waits: the card's mist, gone by 680 ms, and its two souls circling close together. */
export function drawWait(low: FireBuf, high: FireBuf, c: At, b: number, left: number | null, span: number, w: Wait, hue: number, seen: number, lite: boolean): void {
  const sd = hue * RAMP_STEP, step = lite ? 2 : 1, g = Math.max(1, Math.min(RISE.gather, span)), d = drawnIn(left, span), end = left === null ? 1e9 : b + left;
  const f = seen * (w.leaves ? 1 - sst(420, 860, b) : 1), r = lerp(1.1, 0.8, sst(150, 480, b)) * 1.25;
  glow(low, sd, c.x + leanOf(w, b, 14), c.y, RX * r, RY * r, 0.42, 0.42 * sst(0, 120, b) * f * (1 - d * 0.3), 0.5);
  if (d > 0) glow(high, sd, c.x, c.y, RX * 1.875, RY * 1.875, 0.5, 0.5 * d, 0.6);
  for (let z = 0; z < 26; z += step) {
    const p = (b - R(z, 61) * 306) / (680 * (0.55 + 0.5 * R(z, 62)));
    if (p <= 0 || p >= 1) continue;
    const a = ((z + R(z, 63)) / 26) * TAU + 0.5 * p, e = (0.25 + 0.48 * R(z, 64)) * lerp(0.75, 1.05, eOut(p)), x = c.x + Math.cos(a) * 92 * e, y = c.y + 4 + Math.sin(a) * 112 * e, s = 20 + 16 * R(z, 65);
    low.q(VAPOR, x, y, s * (1.7 + 0.8 * p), s * (1 + 0.7 * p), a + 1.5, 0.62, 0.26 * f * Math.sin(Math.PI * p ** 0.7), 0.5, sd + R(z, 66), 0.05 + 0.5 * p, 1, p * 5 + z);
    glow(low, sd, x, y, s * 1.6, s * 1.6, 0.5, 0.083 * f * Math.sin(Math.PI * p), 0.5);
  }
  const al = sst(0, 140, b) * f, dt = 13 * step;
  if (al > 0.003) for (let k = 0; k < 2; k++) {
    const n = 21 + k * 9;
    for (let id = Math.ceil(Math.max(0, b - 728) / dt); id * dt <= b; id++) {
      const p = (b - id * dt) / (560 * (0.55 + 0.75 * R(id, n)));
      if (p >= 1) continue;
      soulAt(w, k, id * dt, end, g, SOUL); soulAt(w, k, Math.max(0, id * dt - 6), end, g, WAS);
      const a = Math.atan2(SOUL.y - WAS.y, SOUL.x - WAS.x), o = (R(id, n + 1) - 0.5) * 2 * (4 + 5 * eOut(p)), x = c.x + SOUL.x - Math.sin(a) * o, y = c.y + SOUL.y + Math.cos(a) * o, s = 5.2 * (1.1 + R(id, n + 2)) * (0.75 + eOut(p));
      const v = al * (lite ? 0.93 : 0.62) * lerp(0.1, 1, clamp(Math.hypot(SOUL.x - WAS.x, SOUL.y - WAS.y) / 1.4)) * (0.14 + 0.5 * R(id, n + 3) * (0.35 + 1.1 * R(id >> 3, n + 6))) * sst(0, 0.1, p + 0.04) * (1 - p) ** 1.35;
      high.q(VAPOR, x, y, s * (2.1 - 0.4 * p), s * (0.95 + 0.4 * p), a + (R(id, n + 4) - 0.5) * (0.5 + 1.2 * p), 0.58, v, 0.55, sd + R(id, n + 5), 0.55 * p, 1, p * 7 + id * 0.37);
      glow(high, sd, x, y, s * 1.8, s * 1.35, 0.46, v * 0.55, 0.55);
    }
    soulAt(w, k, b, end, g, SOUL);
    drawSoul(high, sd, c.x + SOUL.x, c.y + SOUL.y, al, 0.72);
  }
}
/** A soul: a small soft light with no hard edge. */
export function drawSoul(f: FireBuf, sd: number, x: number, y: number, a: number, s: number): void {
  glow(f, sd, x, y, 40 * s, 40 * s, 0.55, 0.6 * a, 0.7); glow(f, sd, x, y, 20 * s, 20 * s, 0.78, 0.62 * a, 0.6); glow(f, sd, x, y, 9 * s, 9 * s, 0.97, 0.6 * a, 0.5);
}

const ring = (f: FireBuf, sd: number, c: At, b: number, far: number, ms: number, a: number, w: number): void => {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.9, far, u) * 1.11;
  f.q(K.SHOCK, c.x, c.y, RX * r, RY * r, 0, 0.7, a * SOFT * (1 - sst(0.35, 1, b / ms)), 0.4, sd + 0.1, lerp(w * 1.5, w * 0.6, u), 0.3, b * 0.0002);
};
const WISP = new Float32Array(15 * 4);
/** The body is whole: `b` ms after it. All of it runs out from under the card. */
export function drawLand(f: FireBuf, c: At, b: number, hue: number, lite: boolean): void {
  if (b < 0 || b > RISE.land) return;
  const sd = hue * RAMP_STEP, fall = Math.exp(-b * 0.009) * SOFT;
  halo(f, sd, c, 1.75, 0.42, 0.75 * fall);
  glow(f, sd, c.x, c.y, 250, 250, 0.7, 0.9 * fall, 0.7);
  ring(f, sd, c, b, 2.15, 340, 1, 0.05);
  ring(f, sd, c, b - 70, 2.3, 460, 0.8, 0.032);
  const edge = (a: number, r: number): [number, number] => [c.x + Math.cos(a) * RX * r, c.y + Math.sin(a) * RY * r];
  const rim = lite ? 12 : 26;
  for (let z = 0; z < rim; z++) {
    const p = (b - 40 * R(z, 47)) / (138 + 299 * R(z, 44));
    if (p <= 0 || p >= 1) continue;
    const a = ((z + R(z, 43) * 1.6) / rim) * TAU, g = 0.35 + 0.9 * R(z, 45), [x, y] = edge(a, 1 + 0.95 * eOut(p) * g);
    f.q(K.SPARK, x, y, 52 * g * (1 - p) + 5, (1.6 + 2.4 * R(z, 48)) * (1 - p * 0.5), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), 1 - p * 0.45, sst(1, 0.5, p) * sst(0, 0.12, p) * SOFT, 0.25, sd + z);
  }
  if (!lite) for (let z = 0; z < 12; z++) {
    const p = b / (420 * (0.6 + 0.5 * R(z, 63)));
    if (p >= 1) continue;
    const a = ((z + 0.5 + (R(z, 64) - 0.5) * 0.8) / 12) * TAU, turn = (z & 1 ? -1 : 1) * (0.3 + 0.45 * R(z, 66)), far = 0.8 * (0.7 + 0.75 * R(z, 67)), head = eOut(Math.min(1, p * 1.15)), tail = head * eIO(clamp((p - 0.1) / 0.9));
    if (head - tail < 0.03) continue;
    for (let i = 0; i < 15; i++) {
      const v = i / 14, s = lerp(tail, head, v), [x, y] = edge(a + turn * s * s, 0.9 + far * s);
      WISP[i * 4] = x; WISP[i * 4 + 1] = y; WISP[i * 4 + 2] = 13 * (1 - p * 0.55) * Math.sin(Math.PI * (0.02 + 0.96 * v)) ** 0.8; WISP[i * 4 + 3] = v;
    }
    f.ribbon(K.THREAD, WISP, 15, 0.75 - 0.4 * p, (1 - sst(0.55, 1, p)) * SOFT, 0.25, sd + R(z, 68), 0.35, b * 0.001);
  }
  for (let z = 0; z < (lite ? 5 : 10); z++) {
    const p = (b - 30 - R(z, 84) * 120) / (620 * (0.5 + 0.5 * R(z, 83)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, 85) * TAU, [ex, ey] = edge(a, 0.95 + 0.1 * R(z, 86)), r = 70 * eOut(p) * (0.4 + 0.8 * R(z, 87)), s = (2 + 2.4 * R(z, 88)) * (1 - p * 0.5), x = ex + Math.cos(a) * r, y = ey + Math.sin(a) * r;
    glow(f, sd, x, y, s * 3.4, s * 3.4, 0.55, 0.5 * (1 - p) * SOFT, 1);
    glow(f, sd, x, y, s * 1.5, s * 1.5, 0.97 - p * 0.3, sst(1, 0.5, p) * SOFT, 0.5);
  }
  for (let z = 0; z < (lite ? 10 : 24); z++) {
    const p = b / (360 * (0.4 + 0.75 * R(z, 77)));
    if (p >= 1) continue;
    const a = (R(z, 78) + R(z, 83) - 1) * Math.PI, v = 1200 * (0.25 + 0.95 * R(z, 79)), d = ((1 - Math.exp(-b * 0.0065)) / 0.0065 / 1000) * v, s = (2 + 2.6 * R(z, 80)) * (1 - p * 0.55);
    f.q(K.SPARK, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, s * 2 + v * Math.exp(-b * 0.0065) * 0.034, s, a, 1 - p * 0.6, sst(1, 0.55, p) * SOFT, 0.3, sd + z);
  }
}
