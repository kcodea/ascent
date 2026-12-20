/**
 * THE PARTING GIFT (R-JENSEN-GIFT-01, owner 2026-12-19): what Jensen & Fi leave behind. Their bundle of dynamite tumbles out of the
 * empty place, bounces once, and drops on the minion that did it. The fuse burns down, one beat of nothing, and it goes.
 *
 * This file is the picture alone, as a pure function of `t` (ms at 1x since the Echo skull burst): nothing here knows about the
 * game, the screen or the clock. Units: a card's frame is 190 wide. Angles turn clockwise, 0 to the right. The table is seen from
 * straight above, so "up" is bigger, with the shadow sliding away. The blast lies under the other cards: only its heart, the pieces
 * and the dynamite are above them, so no number is ever covered by the fire.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import type { PiecePose } from '../shardStream/shardDraw';
import { PIECES } from '../shardStream/shardDraw';
import { DUST, EMBER, FIRE, SHOCK } from './giftFuel';
import { GIFT } from './giftTiming';

/** A card's frame width in this file's units. */
export const GIFT_CARD_W = 190;
const RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2;
/**
 * Mike's own picture of the bundle (`dynamite.webp`, 400 x 277, its painted spark taken out). Drawn this size, the bundle itself is
 * as long on the table as the approved sketch's (187, measured along the sticks). At rest it lies across the card at -30 degrees, the
 * angle he painted it at (the picture already leans -24, so it turns -0.1 more), which keeps the lit end clear of the Attack badge.
 * `DYN_ANCHOR` is the middle of the bundle in the picture, so the bundle, not the picture's empty corners, turns and lands on the
 * card. `FUSE` is the rope's loose end (lower left), from that middle.
 */
const DW = 178, DH = 124, REST = -0.1;
export const DYN_ANCHOR = { x: 0.436, y: 0.467 };
const FUSE = { x: -0.425, y: 0.31 };
/** Where its middle comes to rest on the killer: a little up and right of the card's middle, so the lit end (lower left) stays clear of
 *  the Attack badge and both numbers read the whole time it burns. */
const LAND = { x: 8, y: -32 };
const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;
/** A card struck from above: pressed in, and springing back. */
const punch = (b: number, a: number): number => (b < 0 ? 1 : 1 - a * Math.exp(-b * 0.0115) * Math.cos(b * 0.021));

export interface Pt { x: number; y: number }

// ───────────────────────────────────────────── the poses ─────────────────────────────────────────────

export interface Dynamite { x: number; y: number; w: number; h: number; rot: number; /** Held this far toward the viewer. */ lift: number; /** White hot. */ flash: number; s: number }
/** Where it is, thrown from `S` at `C`. Null when it is not on the board. */
export function dynamitePose(t: number, S: Pt, C: Pt): Dynamite | null {
  if (t <= GIFT.thrown || t >= GIFT.blow) return null;
  const dx = C.x - S.x, dy = C.y - S.y;
  let x: number, y: number, s: number, rot: number, lift: number;
  if (t < GIFT.bounce) {
    const u = seg(t, GIFT.thrown, GIFT.bounce), v = 1 - (1 - u) ** 1.5;
    x = S.x + dx * 0.86 * v; y = S.y + dy * 0.86 * v;
    lift = Math.sin(PI * u) * 1.25; s = lerp(0.65, 1, u) + 0.42 * lift; rot = REST - TAU * 1.5 * (1 - v) * 0.9 - 0.5;
  } else if (t < GIFT.land) {
    const u = seg(t, GIFT.bounce, GIFT.land);
    x = lerp(S.x + dx * 0.86, C.x + LAND.x, u); y = lerp(S.y + dy * 0.86, C.y + LAND.y, u);
    lift = 0.42 * Math.sin(PI * u); s = 1 + 0.3 * lift; rot = lerp(REST - 0.5, REST, u);
  } else {
    const q = sst(500, 680, t);
    x = C.x + LAND.x + 2.5 * q * Math.sin(t * 0.6); y = C.y + LAND.y + 2.5 * q * Math.cos(t * 0.47);
    lift = 0.04; s = punch(t - GIFT.land, 0.1) * (1 + 0.14 * eIn(seg(t, 600, 680))); rot = REST;
  }
  return { x, y, w: DW * s, h: DH * s, rot, lift, flash: 0.75 * eIn(seg(t, 590, GIFT.blow)), s };
}

export interface KillerPose { s: number; x: number; flash: number }
/** The killer under it: pressed in as it lands, then trembling harder and harder, and lit by it. */
export function killerPose(t: number): KillerPose {
  const q = t < GIFT.blow ? sst(470, 680, t) : 0;
  return { s: t < GIFT.blow ? punch(t - GIFT.near, 0.13) * (1 - 0.05 * q) : 1, x: 2.5 * q * Math.sin(t * 0.5), flash: 0.35 * q };
}

/** How long every other card takes to settle again. */
export const SETTLE_MS = 600;
const shake = (b: number, a: number): Pt => (b < 0 || b > 420 ? { x: 0, y: 0 } : { x: a * Math.exp(-b * 0.011) * Math.sin(b * 0.083), y: a * Math.exp(-b * 0.011) * Math.cos(b * 0.067) });
/** The little jolt the whole board takes as it drops. */
export const landShake = (b: number): Pt => shake(b, 3);
/** `b` ms after the blast: the board shakes, and every card is knocked away from it a little, the near ones more. */
export function knockPose(b: number, c: Pt, C: Pt): Pt & { rot: number } {
  const p = shake(b, 17), dx = c.x - C.x, dy = c.y - C.y, l = Math.hypot(dx, dy) || 1;
  const k = b < 0 ? 0 : 9 * Math.min(1.6, 260 / l) * Math.exp(-b * 0.011) * Math.cos(b * 0.05);
  return { x: p.x + (dx / l) * k, y: p.y + (dy / l) * k, rot: Math.sign(dx) * k * 0.004 };
}

const PIECES_MS = 560;
/** Piece `j` of the killer's card, `b` ms after it blew. False when it is gone. */
export function blownPose(b: number, j: number, C: Pt, out: PiecePose): boolean {
  if (b < 0 || b >= PIECES_MS) return false;
  const c = PIECES[j]!.c, v = eOut(b / PIECES_MS), k = v * (0.6 + 0.9 * R(j, 71));
  out.x = C.x + c.x * (1 + 3.6 * k); out.y = C.y + c.y * (1 + 3 * k);
  out.r = (R(j, 72) - 0.5) * 4.4 * v;
  out.s = (1 + 0.35 * Math.sin(PI * v)) * (1 - 0.45 * sst(0.5, 1, v));
  out.er = sst(0.45, 1, v); out.flash = 0.85 * (1 - sst(0.02, 0.42, v));
  return true;
}

// ───────────────────────────────────────────── the light ─────────────────────────────────────────────

const glow = (e: FireBuf, kind: number, x: number, y: number, r: number, heat: number, alpha: number, add: number): void => { if (alpha > 0.004) e.q(kind, x, y, r, r, 0, heat, alpha, add); };
/** A soft light in the card's own shape. */
const halo = (e: FireBuf, kind: number, T: Pt, r: number, heat: number, alpha: number): void => { if (alpha > 0.004) e.q(kind, T.x, T.y, RX * r * 1.25, RY * r * 1.25, 0, heat, alpha, 0.6); };
const shock = (e: FireBuf, b: number, T: Pt, r0: number, r1: number, ms: number, alpha: number, w: number): void => {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(r0, r1, u) * 1.11;
  e.q(SHOCK, T.x, T.y, r, r, 0, 0.8, alpha * (1 - sst(0.35, 1, b / ms)), 0.4, 0.1, lerp(w * 1.5, w * 0.6, u), 0.3, b * 0.0002);
};
/** The ring that leaves the empty place, in the card's own shape. */
function pulse(e: FireBuf, b: number, T: Pt): void {
  if (b < 0 || b > 300) return;
  const u = eOut(b / 300), r = lerp(0.9, 1.5, u) * 1.11;
  e.q(SHOCK, T.x, T.y, RX * r, RY * r, 0, 0.7, 0.7 * (1 - sst(0.35, 1, b / 300)), 0.4, 0.1, lerp(0.075, 0.03, u), 0.3, b * 0.0002);
}
/** Pale dust puffed out flat from under it. `r` = the size of what landed there, `size` = of a puff. */
function dust(e: FireBuf, b: number, T: Pt, r: number, size: number, sd: number): void {
  if (b < 0 || b > 420) return;
  for (let z = 0; z < 9; z++) {
    const p = b / (520 * (0.6 + 0.5 * R(z, sd)));
    if (p >= 1) continue;
    const a = ((z + 0.5 * R(z, sd + 1)) / 9) * TAU - PI, g = 0.95 + 0.7 * eOut(p) * (0.5 + 0.6 * R(z, sd + 2)), s = size * (0.5 + 0.8 * eOut(p));
    e.q(DUST, T.x + Math.cos(a) * RX * r * g, T.y + Math.sin(a) * RY * r * g, s, s, R(z, sd + 3) * 6, 0.55, 0.6 * (1 - p), 0, R(z, sd + 4), p * 0.8, 0, -p * 0.1);
  }
}
/** The rope's loose end, where it burns: turns and lands with the bundle. */
export function fuseAt(d: Dynamite): Pt {
  const c = Math.cos(d.rot), q = Math.sin(d.rot), fx = d.w * FUSE.x, fy = d.h * FUSE.y;
  return { x: d.x + fx * c - fy * q, y: d.y + fx * q + fy * c };
}
/** The lit end of the fuse: a small hot light throwing sparks. `left` = how much of it there still is. */
function fuse(e: FireBuf, t: number, d: Dynamite): void {
  const left = 1 - seg(t, 60, 660), s = d.s * 1.1 * (0.75 + 0.35 * left), { x, y } = fuseAt(d);
  glow(e, K.GLOW, x, y, 34 * s, 0.6, 0.8, 0.8);
  for (let k = 0; k < 9; k++) {
    const L = 110 + 60 * R(k, 3), n = Math.floor((t + R(k, 1) * L) / L), u = ((t + R(k, 1) * L) % L) / L, a = R(k + n * 13, 5) * TAU, g = (6 + 44 * eOut(u) * (0.4 + 0.8 * R(k + n, 6))) * s;
    e.q(K.SPARK, x + Math.cos(a) * g, y + Math.sin(a) * g, (13 * (1 - u) + 3) * s, 2.1 * s, a, 1 - 0.4 * u, 1 - u * u, 0.3, k);
  }
  glow(e, K.GLOW, x, y, 11 * s, 1, 1, 0.4);
}

const BLAST = 170, LIFE = 420;
/** It goes off. Everything that reaches past the killer's own place lies on the table, under the other cards. */
function boom(under: FireBuf, over: FireBuf, b: number, C: Pt): void {
  if (b < 0 || b > LIFE * 1.9) return;
  const r = BLAST;
  glow(under, K.GLOW, C.x, C.y, r * 2.1, 0.4, 0.8 * Math.exp(-b * 0.008), 0.7);
  glow(under, EMBER, C.x, C.y, r * 0.95, 0.5, 0.5 * sst(0, 80, b) * (1 - sst(260, LIFE * 1.7, b)), 0.6); // the table still warm
  shock(under, b, C, r * 0.4, r * 2.1, 360, 1, 0.045);
  shock(under, b - 55, C, r * 0.4, r * 1.6, 340, 0.6, 0.04);
  for (let k = 0; k < 10; k++) {
    const p = (b - 30 - 40 * R(k, 21)) / (LIFE * 1.25);
    if (p <= 0 || p >= 1) continue;
    const a = ((k + R(k, 22)) / 10) * TAU, g = r * (0.25 + 0.75 * eOut(p) * (0.6 + 0.6 * R(k, 23))), s = r * (0.3 + 0.3 * eOut(p));
    under.q(DUST, C.x + Math.cos(a) * g, C.y + Math.sin(a) * g, s, s, R(k, 24) * 6, 0.6, 0.5 * (1 - p), 0, R(k, 25), p * 0.8, 0, -p * 0.1);
  }
  for (let k = 0; k < 18; k++) { // tongues licking out flat
    const p = b / (LIFE * 0.62 * (0.6 + 0.6 * R(k, 31)));
    if (p >= 1) continue;
    const a = ((k + R(k, 32)) / 18) * TAU, L = r * (0.7 + 0.5 * R(k, 33)) * sst(0, 0.15, p) * (1 - 0.4 * p), g = r * 0.65 * eOut(p) + L * 0.5;
    under.q(K.TONGUE, C.x + Math.cos(a) * g, C.y + Math.sin(a) * g, L * 0.34, L * 0.5, a + PI / 2, 1 - 0.4 * p, 1, 0.25, R(k, 34), 0.04 + 0.8 * p, 1, b * 0.0016);
  }
  for (let k = 0; k < 18; k++) {
    const p = (b - 18 * R(k, 11)) / (LIFE * (0.6 + 0.5 * R(k, 12)));
    if (p <= 0 || p >= 1) continue;
    const heart = k % 3 === 0, a = ((k + R(k, 13)) / 18) * TAU, g = r * (0.1 + 0.8 * eOut(p) * (0.55 + 0.6 * R(k, 14))) * (heart ? 0.35 : 1), s = r * (0.2 + 0.34 * eOut(Math.min(1, 1.6 * p))) * 1.15 * (heart ? 0.85 : 1);
    (heart ? over : under).q(FIRE, C.x + Math.cos(a) * g, C.y + Math.sin(a) * g, s, s, R(k, 15) * 6 + p, 1.1 - 0.6 * p, 1 - sst(0.7, 1, p), 0.25, R(k, 16), 0.02 + 0.75 * p, k % 3 === 1 ? 0 : 1, -0.2 * p);
  }
  glow(over, K.GLOW, C.x, C.y, r * 0.8, 1, Math.exp(-b * 0.022), 0.5);
  for (let k = 0; k < 36; k++) {
    const p = b / (430 * (0.4 + 0.75 * R(k, 41)));
    if (p >= 1) continue;
    const a = (k + R(k, 42)) / 36 * TAU, sp = r * 8 * (0.25 + 0.95 * R(k, 43)), v = sp * Math.exp(-b * 0.0065), f = (sp - v) / 6.5, z = (2 + 2.6 * R(k, 44)) * (1 - p * 0.55);
    under.q(K.SPARK, C.x + Math.cos(a) * f, C.y + Math.sin(a) * f, z * 2 + v * 0.034, z, a, 1 - p * 0.6, sst(1, 0.55, p), 0.3, k);
  }
}

/** One frame of the light. Returns the dynamite, which is a picture of its own. `S` = the empty place, `C` = the killer. */
export function drawGift(under: FireBuf, over: FireBuf, t: number, S: Pt, C: Pt): Dynamite | null {
  if (t > 0) halo(under, K.GLOW, S, 1.5, 0.35, 0.7 * Math.exp(-t * 0.008));
  pulse(under, t, S);
  halo(under, EMBER, C, 1.8, 0.5, 0.9 * sst(420, 660, t) * (1 - sst(680, 700, t)));
  const short = { x: S.x + (C.x - S.x) * 0.86, y: S.y + (C.y - S.y) * 0.86 };
  dust(under, t - GIFT.bounce, short, 0.55, 28, 51);
  dust(under, t - GIFT.land, C, 1, 40, 56);
  const d = dynamitePose(t, S, C);
  if (d) fuse(over, t, d);
  boom(under, over, t - GIFT.blow, C);
  return d;
}
