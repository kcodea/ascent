/**
 * CHAMPION'S ALE, the picture (R-FX-CHAMPION-ALE-01, "Rising Arrow"), under the cards: the ale poured from where it was cast,
 * the arrow off the mug opening under the minion, the shadow of the lifted card and the light of its landing. The crystal
 * treatment is the Ales' own (`aleSigns/signMesh.ts`).
 *
 * A pure function of time. Units: the concept page's, a card 190 wide, with the card's middle at the node.
 */
import { type FireBuf, K as F, R, type Ramp, RAMP_STEP } from '../felFire/fireMesh';
import type { SignBuf } from '../aleSigns/signMesh';
import { atHome, carry } from '../cardCarry';
import { aura, curve, eIn, eIO, eOut, glow, halo, lerp, type Node, PI, pulse, rimSparks, RX, RY, seg, sst, TAU } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';
import { RISE } from './riseTiming';

/** The ale's purple, dark to white hot. */
export const ALE_PURPLE: Ramp = ['#260440', '#7a22d6', '#b063ff', '#dfb4ff', '#ffffff'];
/** The froth's own colours: the second set of the fuel. */
export const FOAM: Ramp = ['#b07a3c', '#ecd0a0', '#fff2d8', '#fffaf0', '#ffffff'];

/** The lifted card's shadow, sliding away from it as it comes closer to you. `up`: how high it is, 0 to 1. */
export function drawShadow(e: Pen, c: Node, up: number): void {
  if (up <= 0.01) return;
  const l = up * 0.8, k = 1.5;
  e.q(F.DARK, c.x + (3 + 46 * l) * c.k, c.y + (5 + 62 * l) * c.k, RX * k * c.k, RY * k * c.k, 0, 0, 0.8 * up, 0);
}

/** Drops of ale thrown off the rim. */
function drops(e: Pen, b: number, c: Node, n: number): void {
  for (let z = 0; z < n; z++) {
    const p = b / (430 * (0.7 + 0.5 * R(z, 20)));
    if (p >= 1) continue;
    const a = ((z + 0.7 * R(z, 21)) / n) * TAU, g = eOut(p), r = (1 + 0.36 * g * (0.75 + 0.4 * R(z, 22)) + 0.05 * g * Math.sin(a * 3 + 20 + p * 2)) * c.k;
    const s = (2 + 2.8 * R(z, 23)) * (1 - 0.45 * p), al = 0.95 * sst(0, 0.1, p) * (1 - sst(0.6, 1, p)), x = c.x + Math.cos(a) * RX * r, y = c.y + Math.sin(a) * RY * r;
    e.q(K.GLOW, x, y, s * 3, s * 3, 0, 0.45, 0.45 * al, 0.8);
    e.q(K.GLOW, x, y, s * 1.35, s * 1.35, 0, 0.9, al, 0.3);
  }
}

/** The landing, `t` ms into a cast: light from under the card, one oval ring rolling out, and sparks off the rim. `lite`: fewer loose bits. */
export function drawLanding(e: Pen, t: number, c: Node, lite: boolean): void {
  const b = t - RISE.hit, less = lite ? 0.4 : 1;
  if (b < 0) return;
  halo(e, c, 1.5, 0.45, 0.75 * Math.exp(-b * 0.008) * (1 - sst(420, 560, b)));
  drops(e, b, c, Math.round(48 * less));
  aura(e, b - 30, c, 0.2, 460, 0.65, 0.55);
  pulse(e, b, c, 1.95, 440, 1, { w: 0.05 });
  rimSparks(e, b, c, Math.round(26 * less), 3, 0.9, 230, 1, 1, 1);
}

const eBack = (x: number): number => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
export interface Pt { x: number; y: number }

/** White beads thrown out of the mug, slowing down, each one popping. */
function froth(e: FireBuf, b: number, x: number, y: number, n: number, sd: number, far: number): void {
  for (let k = 0; k < n; k++) {
    const p = b / (430 * (0.5 + 0.6 * R(k, sd)));
    if (p < 0 || p >= 1) continue;
    const a = ((k + R(k, sd + 1)) / n) * TAU, d = far * eOut(p) * (0.25 + 0.9 * R(k, sd + 2)), r = (3 + 6.5 * R(k, sd + 3)) * sst(0, 0.12, p) * (1 + 0.35 * sst(0.8, 1, p)), al = 1 - sst(0.78, 1, p), bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d;
    e.q(F.GLOW, bx, by, r * 1.9, r * 1.9, 0, 0.92, 0.75 * al, 0.25, RAMP_STEP);
    e.q(F.GLOW, bx, by, r, r, 0, 1, al, 0.15, RAMP_STEP);
  }
}
function spray(e: FireBuf, b: number, x: number, y: number, n: number, sd: number, far: number, life: number): void {
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.55 + 0.6 * R(k, sd)));
    if (p < 0 || p >= 1) continue;
    const a = ((k + R(k, sd + 1)) / n) * TAU, d = far * eOut(p) * (0.3 + 0.8 * R(k, sd + 2)), z = (2 + 2.6 * R(k, sd + 3)) * (1 - 0.5 * p), v = 1 - p;
    e.q(F.SPARK, x + Math.cos(a) * d, y + Math.sin(a) * d, z * 1.8 + 16 * v * v, z, a, 0.55 + 0.4 * R(k, sd + 4), 1 - sst(0.55, 1, p), 0.35, k);
  }
}

/** Froth and a little purple pop where it was cast, and the ale runs over the table to the minion. `from`: where on the board. */
export function drawPour(e: Pen, t: number, from: Pt, c: Node, lite: boolean): void {
  const some = lite ? 0.5 : 1, here: Node = { ...c, x: from.x, y: from.y, off: atHome() };
  if (t < 640) {
    e.on(here);
    glow(e, from.x, from.y, 120, 0.42, 0.75 * Math.exp(-t * 0.009));
    glow(e, from.x, from.y, 52, 0.95, 0.9 * Math.exp(-t * 0.018), 0.4);
    spray(e.buf, t, from.x, from.y, Math.round(26 * some), 5, 150, 430);
    froth(e.buf, t, from.x, from.y, Math.round(20 * some), 9, 74);
  }
  const hd = eIO(seg(t, 10, RISE.arrive)), tl = eIn(seg(t, 70, RISE.arrive + 170));
  if (hd - tl < 0.02) return;
  const dx = c.x - from.x, y = c.y - RY * 0.86, P = curve([[from.x, from.y], [from.x + dx * 0.34, from.y + (y - from.y) * 0.12 - 18], [from.x + dx * 0.74, lerp(from.y, y, 0.52)], [c.x - dx * 0.03, y], [c.x, c.y - 20]], 54);
  const A = 1 - sst(RISE.arrive + 40, RISE.arrive + 170, t), w = 13;
  e.between(here, c);
  e.start();
  for (let i = 0; i < 40; i++) { const v = i / 39, p = P.at(lerp(tl, hd, v)); e.pt(p[0], p[1], w * 1.9 * Math.sin(PI * (0.04 + 0.9 * v)), v); }
  e.rib(K.WISP, 0.55, 0.8 * A, 0.2, 0.3, P.len * (hd - tl) * 0.012 + 0.5, t * 0.0015);
  e.start();
  for (let i = 0; i < 40; i++) { const v = i / 39, p = P.at(lerp(tl, hd, v)); e.pt(p[0], p[1], w * (0.1 + 0.9 * v) * Math.sqrt(Math.max(0, 1 - v ** 12)), v); }
  e.thread(0.72, A, 0.3);
  if (hd < 1) { const p = P.at(hd); glow(e, p[0], p[1], w * 3, 0.6, 0.7 * A); glow(e, p[0], p[1], w * 1.1, 1, A, 0.3); }
}

/** The arrow opens under the card, bigger than it, breaking into mist as the card lands; two small ones sweep up past its sides. */
export function drawArrows(e: Pen, signs: SignBuf, t: number, c: Node, now: number, fade: number): void {
  const one = (x: number, y: number, size: number, alpha: number, gl: number, mist = 0): void => {
    if (alpha <= 0.01 || size < 2) return;
    e.q(K.GLOW, x, y, size * 0.62, size * 0.62, 0, 0.42, gl * alpha * 0.7, 0.6);
    const p = carry(c, x, y);
    signs.sign('arrow', p.x, p.y, size * (c.off?.s ?? 1), now, { alpha: alpha * fade, sx: 1, mist, rot: c.off?.tilt ?? 0 });
  };
  e.on(c);
  one(c.x, c.y - 12, 330 * Math.max(0, eBack(seg(t, RISE.open, RISE.opened))), 0.95 * (1 - sst(RISE.hit - 20, RISE.hit + 130, t)), 0.55, sst(RISE.hit - 30, RISE.hit + 130, t));
  for (const z of [0, 1]) {
    const v = seg(t, 250 + 70 * z, 480 + 70 * z);
    if (v > 0 && v < 1) one(c.x + (z ? 58 : -58), c.y + 80 - 190 * eOut(v), 120, 0.8 * Math.sin(PI * v), 0.3);
  }
}
