/**
 * FLASHOVER'S FUSE, the picture (R-FX-FLASHOVER-FUSE-01). Owner 2026-12-19, concept B "Fuse" on the Flashover concept page.
 *
 * Flashover's frame flares and it flicks a spark at the Dragon's Health number. The spark lights a fuse that burns along the
 * bottom of the card, red turning to gold, and ignites the Attack number. A Gilded Flashover or two Flashovers burn ONE fuse
 * with the full amount (owner ruling 2026-12-19): the engine already hands the Dragon one grant from the first Flashover.
 *
 * A pure function of time. THE TABLE RULE: minions lie flat and the camera looks straight down, so the fuse runs along the
 * card's own bottom edge and every ring pushes OUT from the card or the number. Nothing rises up the screen.
 *
 * Units: card units, a minion is 190 wide (`FUSE_CARD_W`); the layer is scaled to the real size on screen. One fuel ramp
 * carries the colour language: heat .5 is the Health red, .75 the Attack gold, 1 white hot.
 */
import { type FireBuf, type Fuel, K, R } from '../felFire/fireMesh';

const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const TAU = Math.PI * 2;

/** What burns: dark ember, Health red, Attack gold, white hot. */
export const FUSE_FUEL: Fuel = { ramp: ['#2c0705', '#b8241b', '#ff5a4f', '#f0a32a', '#fff6e0'], dark: 'vec3(.05, .02, .02)' };
const RED = 0.5;
const GOLD = 0.76;

/**
 * In ms at 1x from the moment the Dragon's Health goes up: Flashover flares and the spark leaves (`flare`), the spark hits
 * the Health number and the fuse lights (`light`), the fuse reaches the Attack number and THE ATTACK GOES UP (`ignite`), the
 * last light is gone (`end`).
 */
export const FUSE = { flare: 60, light: 230, ignite: 450, end: 880 } as const;
export const FUSE_CARD_W = 190;
/** The Health and the Attack numbers, from the card's middle (the Attack sits bottom left, the Health bottom right). */
const HP: Pt = [66, 82];
const ATK: Pt = [-66, 82];
/** The fuse's bend, under the card's bottom edge. */
const BEND: Pt = [0, 142];
/** The card's rim, as an oval. */
const RIM = { cx: 1.3, cy: 4, rx: 81, ry: 104 } as const;
/** A RING picture draws its ring at .82 of its half size. */
const RING_AT = 0.82;

export type Pt = [number, number];
/** One fuse: the Dragon (`x`,`y`), the Flashover that lit it (`fx`,`fy`, null when the Dragon is Flashover itself), when it
 *  started on the play's clock, and a seed. */
export interface Fused { x: number; y: number; from: number; seed: number; giver: Pt | null }
/** One flare on a Flashover. */
export interface Flared { x: number; y: number; from: number }

const qb = (a: Pt, c: Pt, b: Pt, p: number): Pt => {
  const u = 1 - p;
  return [u * u * a[0] + 2 * u * p * c[0] + p * p * b[0], u * u * a[1] + 2 * u * p * c[1] + p * p * b[1]];
};

/** Flashover's card as it flares: a small swell that settles. `b` = ms since the flare. */
export const flarePose = (b: number): number => (b < 0 ? 1 : 1 + 0.06 * Math.exp(-b * 0.011) * Math.cos(b * 0.019));

/** Flashover's frame flaring: its rim lit hot, and a gold ring pushing out of the card. */
export function drawFlare(over: FireBuf, t: number, F: Flared): void {
  const b = t - F.from;
  if (b < 0 || b > 520) return;
  const cx = F.x + RIM.cx, cy = F.y + RIM.cy, hw = RIM.rx / RING_AT, hh = RIM.ry / RING_AT;
  over.q(K.RING, cx, cy, hw, hh, 0, 0.95, (1 - sst(40, 320, b)) * sst(0, 30, b), 0.7, 3, 0.06, 0, 0);
  if (b < 420) {
    const u = b / 420, s = 1 + 0.34 * eOut(u);
    over.q(K.RING, cx, cy, hw * s, hh * s, 0, GOLD + 0.06, (1 - u) * (1 - u) * sst(0, 40, b), 0.8, 5, 0.09, 0, 0);
  }
}

/** The fuse on one Dragon. Everything goes in front of the cards but a soft pool of light under the Attack number. */
export function drawFuse(over: FireBuf, under: FireBuf, t: number, T: Fused): void {
  const b = t - T.from;
  if (b < 0 || b > FUSE.end) return;
  const hp: Pt = [T.x + HP[0], T.y + HP[1]], at: Pt = [T.x + ATK[0], T.y + ATK[1]], bend: Pt = [T.x + BEND[0], T.y + BEND[1]];

  // THE SPARK: small, fast, on a slight curve from Flashover to the Health number.
  const s0 = FUSE.flare, s1 = FUSE.light;
  if (T.giver && b >= s0 && b < s1) {
    const a: Pt = [T.giver[0], T.giver[1] - 40], d = Math.hypot(hp[0] - a[0], hp[1] - a[1]) || 1;
    const c: Pt = [(a[0] + hp[0]) / 2 - ((hp[1] - a[1]) / d) * 50, (a[1] + hp[1]) / 2 + ((hp[0] - a[0]) / d) * 50];
    const p = eIO(clamp((b - s0) / (s1 - s0 - 20))), fade = 1 - sst(s1 - 30, s1, b);
    for (let i = 9; i >= 1; i--) {
      const q = p - (0.26 * i) / 9;
      if (q < 0) continue;
      const [x, y] = qb(a, c, hp, q), f = 1 - i / 9, r = 4 + 7 * f;
      over.q(K.GLOW, x, y, r, r, 0, GOLD + 0.1 * f, fade * f * f, 1);
    }
    const [x, y] = qb(a, c, hp, p), [x2, y2] = qb(a, c, hp, Math.max(0, p - 0.04));
    over.q(K.GLOW, x, y, 32, 32, 0, GOLD, 0.8 * fade, 1);
    over.q(K.SPARK, x - (x - x2) * 0.5, y - (y - y2) * 0.5, 22, 6, Math.atan2(y - y2, x - x2), 1, fade, 1);
  }

  // THE HEALTH NUMBER takes the spark: a red flash and a red ring out of the number.
  const hb = b - FUSE.light;
  if (hb >= 0 && hb < 380) {
    const u = hb / 380, r = 33 * (1 + 0.7 * eOut(u));
    over.q(K.GLOW, hp[0], hp[1], 60, 60, 0, RED, 0.75 * (1 - u) * sst(0, 30, hb), 1);
    over.q(K.RING, hp[0], hp[1], r / RING_AT, r / RING_AT, 0, RED + 0.05, 0.85 * (1 - u), 0.8, T.seed, 0.12, 0, 0);
  }

  // THE FUSE: burns under the card from the Health number to the Attack number, leaving a line red at the Health end and
  // gold at the Attack end, which then cools away.
  const f0 = FUSE.light, f1 = FUSE.ignite;
  if (b >= f0 && b < f1 + 260) {
    const p = clamp((b - f0) / (f1 - f0)), fade = 1 - sst(f1, f1 + 260, b), N = 20;
    for (let i = 0; i <= N; i++) {
      const q = (i / N) * p, [x, y] = qb(hp, bend, at, q), al = fade * Math.max(0.18, 1 - (p - q) * 2.2), heat = lerp(RED, GOLD, q);
      over.q(K.GLOW, x, y, 15, 15, 0, heat, al, 1);
      if (i % 3 === 0) over.q(K.GLOW, x, y, 34, 34, 0, heat - 0.08, 0.42 * al, 1);
    }
    if (b < f1) {
      const [x, y] = qb(hp, bend, at, p);
      over.q(K.GLOW, x, y, 46, 46, 0, GOLD + 0.06, 0.9, 1);
      over.q(K.GLOW, x, y, 14, 14, 0, 1, 1, 1);
      // It spits: four sparks thrown out from just behind the head, each lives 110 ms.
      for (let z = 0; z < 4; z++) {
        const life = 110, k = Math.floor((b - f0 + z * 28) / life), bb = (b - f0 + z * 28) % life, q0 = Math.max(0, p - bb / (f1 - f0));
        const [px, py] = qb(hp, bend, at, q0), ang = Math.atan2(py - (T.y + RIM.cy), px - T.x) + (R(z + T.seed * 5, k) - 0.5) * 0.9;
        const dd = 26 * (bb / life);
        over.q(K.SPARK, px + Math.cos(ang) * dd, py + Math.sin(ang) * dd, 11 * (1 - bb / life), 3, ang, 0.95, 1 - bb / life, 1);
      }
    }
  }

  // THE ATTACK NUMBER IGNITES: a gold flash, a gold ring out of the number and a burst of sparks. A soft pool of light lies
  // under the card for it.
  const ib = b - FUSE.ignite;
  if (ib >= 0 && ib < 420) {
    const u = ib / 420, g = 75 * (1 + 0.3 * u), r = 35 * (1 + 0.9 * eOut(u));
    under.q(K.GLOW, at[0], at[1], 110, 110, 0, GOLD - 0.1, 0.4 * (1 - u) * sst(0, 30, ib), 0.9);
    over.q(K.GLOW, at[0], at[1], g, g, 0, GOLD, 0.9 * (1 - u) * sst(0, 30, ib), 1);
    over.q(K.RING, at[0], at[1], r / RING_AT, r / RING_AT, 0, GOLD + 0.08, 1 - u, 0.8, T.seed + 1, 0.12, 0, 0);
    if (ib < 300) {
      const v = ib / 300;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + R(i, T.seed + 7) * 0.5, d = (10 + 44 * (0.7 + 0.5 * R(i, T.seed + 10))) * eOut(v);
        over.q(K.SPARK, at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d, 17 * (1 - v * 0.6), 4, a, 0.92, 1 - v, 1);
      }
    }
  }
}
