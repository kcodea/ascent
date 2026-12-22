/**
 * SHOP BUFFS in a fight (R-SHOP-STIR-02, owner 2026-12-20), "Shop Over the Circles": what one looks like. The word Shop, one glowing
 * circle under it (three for the whole Shop) where the minion pictures would be, and under those the Attack and Health gained. Two
 * tendrils of purple mist leave the giver in two directions, circle the word in opposite ways and pull in; the circles light up, the
 * numbers land and one wide, faded ring rolls off.
 *
 * The picture alone, a pure function of `t` (ms at 1x from the first buff). Units: the sketch's, from the pop-up's middle.
 */
import { atHome, type Home } from '../cardCarry';
import { type FireBuf, K } from '../felFire/fireMesh';
import { eIn, eIO, eOut, glow, halo, lerp, mistRing, motes, PI, puffy, pulse, RX, RY, seg, sst, TAU, type Tendril, tendril, track } from './stirDraw';
import { POP } from './stirTiming';

const H = POP.hit;
/** How far out the tendrils circle. */
const size = (one: boolean): { hx: number; hy: number } => ({ hx: one ? 96 : 150, hy: 64 });
/** Past this many repeats at once a buff only lands its number. */
const DRAWN_MAX = 4;

export interface Pop { one: boolean; /** Where the mist leaves the giver, from the pop-up's middle. */ from: { x: number; y: number }; tendrils: Tendril[]; /** The giver died giving it. */ fell: boolean; /** How far from there the giver has moved since: the mist's near end goes with it. */ giver: Home }

export function buildPop(one: boolean, from: { x: number; y: number }, fell = false): Pop {
  const { hx, hy } = size(one), giver: Home = { x: from.x, y: from.y, off: atHome() };
  const tendrils = [-1, 1].map((d): Tendril => {
    const lap: [number, number][] = [], o = d > 0 ? 1.14 : 1;
    for (let j = 0; j <= 64; j += 4) {
      const v = j / 64, a = PI * 0.5 - d * (0.55 + 1.04 * v * TAU), q = lerp(o, 0.9, v * v);
      lap.push([Math.cos(a) * hx * q, Math.sin(a) * hy * q]);
    }
    const P = track([[from.x, from.y], [lerp(from.x, lap[0]![0], 0.35) + d * 30, lerp(from.y, lap[0]![1], 0.4) + 8], ...lap], 150, 2);
    return { from: giver, P, w: d > 0 ? 21 : 18, heat: d > 0 ? 0.74 : 0.5, sd: d > 0 ? 1 : 2, puff: 16, n: 60, al: d > 0 ? 1 : 0.92 };
  });
  return { one, from, tendrils, fell, giver };
}

const oval = new Float32Array(4 * 52);
/** One circle of mist: a Shop minion that gets the buff. `b` ms after it landed. */
function slot(e: FireBuf, t: number, x: number, y: number, k: number, al: number, b: number): void {
  if (al <= 0.01) return;
  const f = b > 0 ? Math.exp(-b * 0.007) : 0, rx = RX * k, ry = RY * k;
  e.q(K.GLOW, x, y, rx * 1.3, ry * 1.3, 0, 0.45 + 0.35 * f, al * (0.45 + 0.5 * f), 0.3);
  for (let j = 0; j < 7; j++) {
    const a = (j / 7) * TAU + t * 0.0013;
    puffy(e, x + Math.cos(a) * rx * 0.45, y + Math.sin(a) * ry * 0.45, 44 * k, j, 0, al * (0.3 + 0.25 * f), j, t, 0.54 + 0.16 * f);
  }
  const n = 48;
  for (let j = 0; j <= n; j++) {
    const v = j / n, a = lerp(-PI, PI, v), q = k * (0.98 + 0.015 * Math.sin(a * 5 + t * 0.006)), o = j * 4;
    oval[o] = x + Math.cos(a) * 81 * q; oval[o + 1] = y + Math.sin(a) * 102 * q; oval[o + 2] = 9; oval[o + 3] = v;
  }
  e.ribbon(K.THREAD, oval, n + 1, 0.68 + 0.27 * f, al * (0.75 + 0.25 * f), 0.25, 0.2, 0.35, 0);
  if (b > 0) pulse(e, b, x, y, k, 1.45, 300, 0.5, 0.035, 0.3, 0.6);
}

export interface WordPose { y: number; h: number; al: number; flash: number }
export interface MedalPose { y: number; z: number; al: number; /** How many buffs have landed: the medallions show their sum. */ landed: number }
export const popEnd = (last: number): number => last + H + 660;

/** Draw a pop-up at `t`: `back` lies under the cards, `mid` over them, `front` on top of the word. `fires`: when each of its buffs went
 *  off. Returns where the word and the medallions are. */
export function drawPop(back: FireBuf, mid: FireBuf, front: FireBuf, t: number, p: Pop, fires: readonly { at: number }[]): { word: WordPose; medal: MedalPose } {
  const last = fires[fires.length - 1]!.at, { hx, hy } = size(p.one);
  let landed = 0;
  for (const f of fires) if (t >= f.at + H - 5) landed++;
  const b = t - H - (landed > 0 ? fires[landed - 1]!.at : 0), f = landed > 0 && b > 0 ? Math.exp(-b * 0.008) : 0;
  const al = sst(80, 230, t) * (1 - sst(last + POP.out, last + POP.gone, t)), up = -12 * eIn(seg(t, last + POP.out, last + POP.gone));
  if (p.fell) halo(back, p.from.x, p.from.y + RY * 0.6, 1.5, 0.4, 0.55 * Math.exp(-Math.max(0, t) * 0.008));
  glow(back, 0, 0, hx * 1.15, 0.45, (0.34 + 0.5 * f) * al, 0.4, hy * 1.35);
  const slots = p.one ? 1 : 3;
  for (let j = 0; j < slots; j++) slot(mid, t, p.one ? 0 : (j - 1) * 70, -6 + up, p.one ? 0.27 : 0.25, al, landed > 0 ? b - (p.one ? 0 : Math.abs(j - 1) * 45) : -1);
  fires.forEach((fire, i) => {
    const u = t - fire.at, r = u - H;
    if (i < DRAWN_MAX) {
      back.on(p.giver);
      glow(back, p.from.x, p.from.y, 44, 0.55, 0.6 * sst(0, 40, u) * (1 - sst(90, 190, u)), 0.5);
      back.free();
      const s = seg(u, 0, 440), h = lerp(s, eIO(s), 0.5), tl = seg(u, 140, H) ** 1.1, a = sst(0, 45, u) * (1 - sst(H - 12, H + 36, u));
      for (const T of p.tendrils) tendril(front, u, T, Math.min(tl, h - 0.02), h, a * T.al);
    }
    if (i >= DRAWN_MAX || r <= 0 || r >= 640) return;
    const v = eOut(Math.min(1, r / 620)), A = 1 - sst(0.35, 1, r / 620);
    for (const q of [0, 1]) mistRing(back, r, 0, 0, hx, hy * 1.15, lerp(0.95, q ? 1.5 : 1.75, v), (q ? 22 : 17) * (0.6 + 0.6 * v), 0, 0.04, q ? 0.5 : 0.62, (q ? 0.34 : 0.5) * A, 0.3 + q * 0.4);
    motes(back, r, 0, 0, 9, 803 + i, 74, 540, 0.95);
  });
  return {
    word: { y: -52 + up, h: 40 * (0.88 + 0.12 * eOut(seg(t, 80, 230))) * (1 + 0.14 * f), al, flash: 0.6 * f },
    medal: { y: 52 + up, z: 64 * (1 + 0.45 * Math.exp(-Math.max(0, b) * 0.012)), al: sst(H - 5, H + 45, t - fires[0]!.at) * (1 - sst(last + POP.out, last + POP.out + 140, t)), landed: Math.max(1, landed) },
  };
}
