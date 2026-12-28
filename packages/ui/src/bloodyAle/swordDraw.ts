/**
 * BLOODY ALE, the picture (R-FX-BLOODY-ALE-01, "Raised High"): the ale poured from where it was cast, the mug's own sword rising over the
 * minion, point up, and the light of the two of them landing. The crystal treatment is the Ales' own (`aleSigns/signMesh.ts`).
 *
 * The sword is the one thing drawn over a card, and only until it lands. Everything else lies on the table under the cards.
 *
 * A pure function of time. Units: the concept page's, a card 190 wide, with the card's middle at the node.
 */
import { K as F, R, type Ramp, RAMP_STEP } from '../felFire/fireMesh';
import type { SignBuf } from '../aleSigns/signMesh';
import { atHome, carry } from '../cardCarry';
import { curve, eIn, eIO, eOut, glow, halo, lerp, type Node, PI, pulse, rimSparks, RX, RY, seg, sst, TAU } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';
import { SWORD } from './swordTiming';

/** The ale's red, dark to white hot. */
export const ALE_RED: Ramp = ['#360307', '#a50d14', '#ee2a2c', '#ff9a92', '#fff4ee'];
/** The froth's own colours: the second set of the fuel. */
export const FOAM: Ramp = ['#b07a3c', '#ecd0a0', '#fff2d8', '#fffaf0', '#ffffff'];

export interface Pt { x: number; y: number }

/** The lifted card's shadow, sliding away from it as it comes closer to you. `up`: how high it is, 0 to 1. */
export function drawShadow(e: Pen, c: Node, up: number): void {
  if (up <= 0.01) return;
  const l = up * 0.84, k = 1.5;
  e.q(F.DARK, c.x + 3 + 46 * l, c.y + 5 + 62 * l, RX * k, RY * k, 0, 0, 0.8 * up, 0);
}

/** White beads thrown out of the mug, slowing down, each one popping, and a little red spray. `lite`: fewer of both. */
export function drawFroth(e: Pen, t: number, at: Pt, lite: boolean): void {
  if (t < 0 || t > 500) return;
  const some = lite ? 0.5 : 1, b = e.buf, beads = Math.round(20 * some), drops = Math.round(26 * some);
  e.on({ x: at.x, y: at.y, k: 1, i: 0, hit: 0, d: 1, gap: 0, set: 0, off: atHome() });
  glow(e, at.x, at.y, 120, 0.42, 0.75 * Math.exp(-t * 0.009));
  glow(e, at.x, at.y, 52, 0.95, 0.9 * Math.exp(-t * 0.018), 0.4);
  for (let k = 0; k < drops; k++) {
    const p = t / (430 * (0.55 + 0.6 * R(k, 5)));
    if (p >= 1) continue;
    const a = ((k + R(k, 6)) / drops) * TAU, d = 150 * eOut(p) * (0.3 + 0.8 * R(k, 7)), z = (2 + 2.6 * R(k, 8)) * (1 - 0.5 * p), v = 1 - p;
    b.q(F.SPARK, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, z * 1.8 + 16 * v * v, z, a, 0.55 + 0.4 * R(k, 9), 1 - sst(0.55, 1, p), 0.35, k);
  }
  for (let k = 0; k < beads; k++) {
    const p = t / (430 * (0.5 + 0.6 * R(k, 9)));
    if (p >= 1) continue;
    const a = ((k + R(k, 10)) / beads) * TAU, d = 74 * eOut(p) * (0.25 + 0.9 * R(k, 11)), al = 1 - sst(0.78, 1, p);
    const r = (3 + 6.5 * R(k, 12)) * sst(0, 0.12, p) * (1 + 0.35 * sst(0.8, 1, p)), x = at.x + Math.cos(a) * d, y = at.y + Math.sin(a) * d;
    b.q(F.GLOW, x, y, r * 1.9, r * 1.9, 0, 0.92, 0.75 * al, 0.25, RAMP_STEP);
    b.q(F.GLOW, x, y, r, r, 0, 1, al, 0.15, RAMP_STEP);
  }
}

/** The ale runs over the table to the minion. `from`: where on the board. */
export function drawPour(e: Pen, t: number, from: Pt, c: Node): void {
  const hd = eIO(seg(t, 10, SWORD.arrive)), tl = eIn(seg(t, 70, SWORD.arrive + 170));
  if (hd - tl < 0.02) return;
  const dx = c.x - from.x, y = c.y - RY * 0.86, P = curve([[from.x, from.y], [from.x + dx * 0.34, from.y + (y - from.y) * 0.12 - 18], [from.x + dx * 0.74, lerp(from.y, y, 0.52)], [c.x - dx * 0.03, y], [c.x, c.y - 20]], 54);
  const A = 1 - sst(SWORD.arrive + 40, SWORD.arrive + 170, t), w = 10;
  e.between({ ...c, x: from.x, y: from.y, off: atHome() }, c);
  e.start();
  for (let i = 0; i < 40; i++) { const v = i / 39, p = P.at(lerp(tl, hd, v)); e.pt(p[0], p[1], w * 1.9 * Math.sin(PI * (0.04 + 0.9 * v)), v); }
  e.rib(K.WISP, 0.55, 0.8 * A, 0.2, 0.2, P.len * (hd - tl) * 0.012 + 0.5, t * 0.0015);
  e.start();
  for (let i = 0; i < 40; i++) { const v = i / 39, p = P.at(lerp(tl, hd, v)); e.pt(p[0], p[1], w * (0.1 + 0.9 * v) * Math.sqrt(Math.max(0, 1 - v ** 12)), v); }
  e.thread(0.72, A, 0.2);
  if (hd < 1) { const p = P.at(hd); glow(e, p[0], p[1], w * 3, 0.6, 0.7 * A); glow(e, p[0], p[1], w * 1.1, 1, A, 0.3); }
}

/** The sword over the minion: small, up toward you, and down with the card. Gone as it lands. `fade`: its card is being let go. */
export function drawSword(e: Pen, signs: SignBuf, t: number, c: Node, now: number, fade: number): void {
  const alpha = 0.92 * sst(SWORD.rise, SWORD.shown, t) * (1 - sst(SWORD.hit - 12, SWORD.hit, t)) * fade;
  if (alpha <= 0.01) return;
  const u = eOut(seg(t, SWORD.rise, SWORD.risen)), d = eIn(seg(t, SWORD.hit - 60, SWORD.hit)), lift = u * (1 - d);
  const size = lerp(lerp(81, 220, u), 135, d), x = c.x, y = c.y - 22 * u + 20 * d;
  e.on(c);
  e.q(K.GLOW, x, y, size * 0.62, size * 0.62, 0, 0.42, 0.4 * alpha, 0);
  e.q(F.DARK, x + 26 * lift, y + 38 * lift, size * 0.36, size * 0.4, 0, 0, 0.16 * lift * alpha, 0);
  const p = carry(c, x, y);
  signs.sign('sword', p.x, p.y, size * (c.off?.s ?? 1), now, { alpha, sx: 1, rot: PI + (c.off?.tilt ?? 0), drift: 0.15 });
}

/** Drops of ale thrown off the rim. */
function drops(e: Pen, b: number, c: Node, n: number): void {
  for (let z = 0; z < n; z++) {
    const p = b / (430 * (0.7 + 0.5 * R(z, 20)));
    if (p >= 1) continue;
    const a = ((z + 0.7 * R(z, 21)) / n) * TAU, g = eOut(p), r = 1 + 0.22 * g * (0.75 + 0.4 * R(z, 22)) + 0.05 * g * Math.sin(a * 3 + 20 + p * 2);
    const s = (2 + 2.8 * R(z, 23)) * (1 - 0.45 * p), al = 0.85 * sst(0, 0.1, p) * (1 - sst(0.6, 1, p)), x = c.x + Math.cos(a) * RX * r, y = c.y + Math.sin(a) * RY * r;
    e.q(K.GLOW, x, y, s * 3, s * 3, 0, 0.45, 0.45 * al, 0.8);
    e.q(K.GLOW, x, y, s * 1.35, s * 1.35, 0, 0.9, al, 0.3);
  }
}

/** Light under the card while the sword is over it, then the landing: two small rings that stay close to it, and short sparks off the rim. */
export function drawLanding(e: Pen, t: number, c: Node, lite: boolean): void {
  const b = t - SWORD.hit, less = lite ? 0.4 : 1;
  halo(e, c, 1.24 + 0.1 * eOut(seg(t, SWORD.rise, SWORD.risen)), 0.3, 0.5 * sst(140, 230, t) * (1 - sst(SWORD.hit, SWORD.hit + 220, t)), 0.2);
  if (b < 0) return;
  halo(e, c, 1.28, 0.35, 0.6 * Math.exp(-b * 0.009) * (1 - sst(400, 520, b)), 0.3);
  drops(e, b, c, Math.round(26 * less));
  pulse(e, b, c, 1.26, 300, 1, { w: 0.045, trail: 0.14 });
  pulse(e, b - 60, c, 1.36, 320, 0.55, { w: 0.03, trail: 0.12 });
  rimSparks(e, b, c, Math.round(24 * less), 7, 0.5, 230, 1, 1, 1);
}
