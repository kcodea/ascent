/**
 * FABLE BECOMES A LEGEND, the picture (R-FX-FABLE-01, owner 2026-12-27: "create bespoke animations for all of the fable transformations and
 * his end of turn"). In every legend's painting one thing is made of Fable's golden light: a claw, a wing, a coin, a mug. That thing does the
 * changing. And his End of Turn: a page of his story drops into his hand.
 *
 * A pure function of time. Units: a card 118 wide, its centre at 0, 0. THE TABLE RULE: everything lies flat on or round the card.
 */
import { type FireBuf, type Fuel, K, R, RAMP_STEP, type Ramp, type StripPoint } from '../felFire/fireMesh';
import { back, clamp, eIO, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';
import { cut, FACE, middle, OVAL, type Poly, shatter, strips } from './fableCut';

const TAU = Math.PI * 2;
export const LEGENDS = ['dragonslayer', 'king', 'undying', 'archmage', 'merchantprince', 'bard', 'avenger', 'inventor', 'warlord', 'gembaron', 'innkeeper', 'worldeater'] as const;
export type Legend = (typeof LEGENDS)[number];
export type FableScene = Legend | 'page';

const COLOURS = {
  gold: ['#3a1502', '#b8620a', '#ffb52a', '#ffe79a', '#fffdf2'], ember: ['#260300', '#b01c00', '#ff6a10', '#ffd070', '#fffbe8'],
  teal: ['#02201c', '#077a68', '#22d8b4', '#a4ffe6', '#f6fffc'], star: ['#050a34', '#1b3fc8', '#58a4ff', '#cfe8ff', '#ffffff'],
  ale: ['#3a1600', '#b06008', '#f6ab22', '#ffeeb8', '#fffef8'], ruby: ['#28000a', '#a00424', '#f42a48', '#ffb0b0', '#fff6f4'],
  maw: ['#12031f', '#4a1488', '#9a48f0', '#e0b4ff', '#fdf6ff'], dust: ['#2a1c10', '#6e5236', '#b8966c', '#e6d2b0', '#fffaf0'],
} satisfies Record<string, Ramp>;
type Ink = keyof typeof COLOURS;
const INKS = Object.keys(COLOURS) as Ink[];
export const FABLE_FUEL: Fuel = { ramp: COLOURS.gold as Ramp, ramps: INKS.map((k) => COLOURS[k] as Ramp), dark: 'vec3(.03, .02, .03)', smoky: true };
/** The colours a painting can be washed in (`poly`'s `wash`). */
export const WASH = { none: 0, gold: 1, night: 2, ash: 3 } as const;

/** In ms. `swap`: the card underneath becomes the legend (always hidden then). `land`: it is down, and its keywords show. */
export const FABLE_TIMES: Readonly<Record<Legend, { swap: number; land: number; end: number }>> = {
  dragonslayer: { swap: 350, land: 820, end: 1400 }, king: { swap: 640, land: 760, end: 1450 }, undying: { swap: 800, land: 930, end: 1600 },
  archmage: { swap: 620, land: 900, end: 1450 }, merchantprince: { swap: 530, land: 860, end: 1400 }, bard: { swap: 330, land: 860, end: 1450 },
  avenger: { swap: 500, land: 860, end: 1650 }, inventor: { swap: 230, land: 880, end: 1450 }, warlord: { swap: 680, land: 960, end: 1550 },
  gembaron: { swap: 330, land: 840, end: 1450 }, innkeeper: { swap: 520, land: 1040, end: 1600 }, worldeater: { swap: 560, land: 1090, end: 1650 },
};
/** `land`: the page is in his hand. `hit`: its light is in both numbers, and they go up. */
export const PAGE = { land: 300, hit: 430, end: 950 } as const;

export interface PropOpts { h?: number; rot?: number; flip?: boolean; flash?: number; alpha?: number; lift?: number; tint?: number; /** Turns round this point of the picture (0..1). */ ax?: number; ay?: number }
export type Prop = 'claw' | 'crown' | 'hand' | 'moon' | 'coin' | 'wing' | 'feather' | 'armhammer' | 'wolf1' | 'wolf2' | 'pick' | 'foam' | 'jawtop' | 'jawbottom' | 'page' | 'mug' | 'ruby' | `pic_${string}`;
export interface Move { x?: number; y?: number; rot?: number; sx?: number; sy?: number; flash?: number; alpha?: number; dark?: number; wash?: number; amount?: number }
/** The four sheets of light, bottom to top, and the pictures between them. `prop` layers: 0 behind the card, 1 on it, 2 over the light. */
export interface Sheets {
  under: FireBuf; back: FireBuf; over: FireBuf; top: FireBuf;
  prop: (layer: 0 | 1 | 2, id: Prop, x: number, y: number, w: number, o?: PropOpts) => void;
  /** A piece of a painting: Fable's, the legend's, or the skin over it (rubies, ale). */
  poly: (what: 'old' | 'new' | 'skin', p: Poly, m?: Move) => void;
}
/** The card this frame. `s` its size, `sx` how far it is turned (1 flat, 0 edge on), `a` how much it is there. */
export interface Pose { x: number; y: number; s: number; sx: number; rot: number; a: number }

let S: Sheets, ink = 0;
/** The abilities (`fableActs.ts`) draw with these same tools. */
export const onSheets = (s: Sheets): void => { S = s; };
export const use = (k: Ink): void => { ink = INKS.indexOf(k) * RAMP_STEP; };
export const q = (b: FireBuf, kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, al: number, add: number, sd = 0, p0 = 0, p1 = 1, p2 = 0): void => b.q(kind, x, y, w, h, rot, heat, al, add, ink + (sd % RAMP_STEP), p0, p1, p2);
export const bell = (t: number, a: number, b: number, c: number): number => (t <= a || t >= c ? 0 : t < b ? sst(a, b, t) : 1 - sst(b, c, t));
/** Overshoots and settles, from 1 down to 0. */
export const ring = (b: number, f = 0.02, d = 0.0085): number => (b < 0 ? 0 : Math.exp(-b * d) * Math.cos(b * f));

// ───────────── the shared pieces ─────────────
/** Sparks thrown out from the card's edge (`edge` 1) or from a point (0). */
export function spray(b: FireBuf, t: number, x: number, y: number, n: number, sd: number, far: number, life: number, size = 1, edge = 0, a0 = 0, wide = TAU, fall = 30): void {
  if (t < 0 || t > life * 1.25) return;
  for (let k = 0; k < n; k++) {
    const L = life * (0.45 + 0.8 * R(k, sd)), p = t / L;
    if (p >= 1) continue;
    const a = a0 + (R(k, sd + 1) - 0.5) * wide, d = eOut(p) * far * (0.3 + 0.9 * R(k, sd + 2)), z = size * (2 + 2.6 * R(k, sd + 3)) * (1 - p * 0.55);
    q(b, K.SPARK, x + Math.cos(a) * (52 * edge + d), y + Math.sin(a) * (68 * edge + d) + fall * p * p, z * (1.5 + 2.6 * (1 - p)), z * 0.9, a, 1 - p * 0.45, sst(1, 0.55, p), 0.4, k);
  }
}
/** Soft motes that hang and fade. */
export function motes(b: FireBuf, t: number, x: number, y: number, n: number, sd: number, far: number, life: number, edge = 0, rise = 16): void {
  if (t < 0 || t > life) return;
  for (let k = 0; k < n; k++) {
    const p = t / (life * (0.5 + 0.5 * R(k, sd)));
    if (p >= 1) continue;
    const a = R(k, sd + 1) * TAU, d = eOut(p) * far * (0.25 + 0.85 * R(k, sd + 2)), z = 1.6 + 2.6 * R(k, sd + 3);
    q(b, K.GLOW, x + Math.cos(a) * (50 * edge + d) + Math.sin(p * 5 + k) * 3, y + Math.sin(a) * (66 * edge + d) - rise * p, z, z, 0, 0.85, 0.95 * sst(0, 0.12, p) * sst(1, 0.4, p), 0.35, k);
  }
}
/** Pale table dust pushed out from under a card that lands. */
function dust(t: number, n = 16, z = 1): void {
  if (t < 0 || t > 520) return;
  const was = ink;
  use('dust');
  for (let k = 0; k < n; k++) {
    const p = t / (380 + 140 * R(k, 71));
    if (p >= 1) continue;
    const a = (k / n) * TAU + R(k, 72), d = eOut(p);
    q(S.under, K.PUFF, Math.cos(a) * (48 + 38 * d) * z, Math.sin(a) * (64 + 34 * d) * z, 15 + 17 * d, 13 + 14 * d, a, 0.75, 0.5 * (1 - p), 0.05, k, 0.15 + 0.5 * p, 1, p * 0.2);
  }
  ink = was;
}
/** The legend is down: warm light behind the card, one wave out over the table, sparks off its edge. */
function arrive(t: number, sd: number, z = 1): void {
  if (t < 0) return;
  const f = Math.exp(-t * 0.0052) * sst(620, 380, t);
  q(S.under, K.GLOW, 0, 0, 122 * z, 138 * z, 0, 0.52, f, 0.4);
  q(S.under, K.STAR, 0, 0, (98 + 46 * eOut(t / 280)) * z, (114 + 46 * eOut(t / 280)) * z, 0.4, 0.95, Math.exp(-t * 0.009) * sst(420, 260, t), 0.3, sd);
  const w = t / 430;
  if (w < 1) q(S.under, K.SHOCK, 0, 0, 62 + 74 * eOut(w), 80 + 74 * eOut(w), 0, 0.72, 0.75 * (1 - w) ** 1.4, 0.4, sd, 0.035, 0.12, 0.2);
  spray(S.over, t, 0, 0, 26, sd + 3, 62, 430, 1, 1);
  motes(S.over, t - 30, 0, 0, 16, sd + 9, 58, 780, 1);
}
/** The light in his hand, where the painting's glowing arm comes down. Every change starts from it. */
function hand(t: number, len = 260): void {
  const a = bell(t, 0, 90, len);
  if (a <= 0) return;
  q(S.over, K.GLOW, 13, 44, 26 + 14 * a, 24 + 12 * a, 0, 0.72, 0.85 * a, 0.5);
  q(S.over, K.STAR, 13, 46, 20 + 26 * a, 20 + 26 * a, 0.3 + t * 0.001, 1, 0.9 * a, 0.35, 5);
}
const strip: StripPoint[] = Array.from({ length: 33 }, () => [0, 0, 0, 0, 0, 0, 0]);
/** A burning line from one place to another. */
export function slash(b: FireBuf, x0: number, y0: number, x1: number, y1: number, w: number, heat: number, al: number, eaten: number, sd: number, ph: number, bow = 0): void {
  const n = 13, l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
  for (let i = 0; i < n; i++) {
    const v = i / (n - 1), c = Math.sin(v * Math.PI), p = strip[i]!;
    p[0] = lerp(x0, x1, v) + nx * bow * c; p[1] = lerp(y0, y1, v) + ny * bow * c; p[2] = w * (0.12 + 0.88 * c); p[3] = heat; p[4] = al * sst(0, 0.12, v) * sst(1, 0.88, v); p[5] = eaten; p[6] = (v * l) / 150;
  }
  b.strip(strip, n, ink + (sd % RAMP_STEP), 1.7, ph, 0.3);
}
/** A thin bright strand through `f`. */
const line = new Float32Array(4 * 33), soft = new Float32Array(66);
/** `ends`: 1 thins out at both ends, 2 is a tail that thins out behind its head. */
export function thread(b: FireBuf, n: number, f: (v: number, i: number) => readonly [number, number], w: number, al: number, sd: number, ph: number, heat = 1, ends: 0 | 1 | 2 = 0): void {
  for (let i = 0; i < n; i++) { const v = i / (n - 1), [x, y] = f(v, i), o = i * 4; line[o] = x; line[o + 1] = y; const z = ends === 0 ? 1 : ends === 1 ? sst(0, 0.14, v) * sst(1, 0.86, v) : v * sst(0, 0.5, v); soft[i * 2] = 1; soft[i * 2 + 1] = z; line[o + 2] = ends === 2 ? w * (0.25 + 0.75 * v) : w * (ends ? 0.45 + 0.55 * z : 1); line[o + 3] = v; }
  b.ribbon(K.THREAD, line, n, heat, al, 0.45, ink + (sd % RAMP_STEP), 1.2, ph, ends ? soft : null);
}

interface Scene { draw: (t: number) => void; pose: (t: number, p: Pose) => void }
const at = FABLE_TIMES;

// ───────────── 1. DRAGONSLAYER: one rake of the claw ─────────────
const RAKE = { from: 290, to: 440, open: 540 } as const;
const GASH = { nx: 0.982, ny: -0.19, d: [-27, -8.5, 9.5, 28] } as const;
const RIPS = strips(GASH.nx, GASH.ny, GASH.d);
/** How far down the talons are. */
const rakeY = (t: number): number => lerp(-104, 104, seg(t, RAKE.from + 30, RAKE.to) ** 1.35);
const dragonslayer: Scene = {
  draw(t) {
    use('ember');
    const b = t - RAKE.open, tip = rakeY(t);
    hand(t);
    motes(S.under, t - 60, 0, 0, 18, 4, 60, 420, 1, 40);
    if (t > 200) {
      const u = eOut(seg(t, RAKE.open - 30, RAKE.open + 330));
      RIPS.forEach((p, i) => {
        const s = i - 2, far = Math.abs(s) || 0.55, gone = seg(t, RAKE.open + 60 + 24 * far, RAKE.open + 340);
        S.poly('old', p, { x: (s || 0.5) * 25 * u + (b < 0 ? s * 0.9 * seg(t, RAKE.to, RAKE.open) : 0), y: (i % 2 ? -1 : 1) * 14 * u + 34 * gone * gone, rot: (s || -0.6) * 0.17 * u, sx: 1 - 0.45 * u, flash: 0.22 * bell(t, RAKE.to - 60, RAKE.to, RAKE.open + 40) + 0.35 * bell(b, 40, 200, 420), alpha: 1 - gone });
      });
    }
    // the four cuts burn from the top down as the talons pass, then flare out
    for (let k = 0; k < 4; k++) {
      const d = GASH.d[k]!, half = 70 * Math.sqrt(Math.max(0, 1 - (d / FACE.x) ** 2)), P = (y: number): [number, number] => [d / GASH.nx + (y * -GASH.ny) / GASH.nx, y], y1 = Math.min(half + 5, tip - 6);
      if (t < RAKE.from + 40 || y1 < -half) continue;
      const [x0, y0] = P(-half - 5), [X, Y] = P(y1), live = 1 - sst(RAKE.open + 20, RAKE.open + 260, t), w = 6.5 + 5 * bell(t, RAKE.to, RAKE.open, RAKE.open + 200);
      slash(S.over, x0, y0, X, Y, w * 1.7, 0.55, 0.9 * live, 0.1, k * 3 + 1, t * 0.004, 2);
      slash(S.over, x0, y0, X, Y, w * 0.75, 1, live, 0.02, k * 3 + 2, t * 0.006, 2);
      if (t < RAKE.to + 30) { q(S.top, K.GLOW, X, Y, 15, 19, 0, 0.9, 0.9, 0.4); spray(S.top, (t - RAKE.from) % 90, X, Y, 6, k * 7 + 20, 34, 150, 0.9, 0, -1.3, 1.6); }
    }
    // the claw: up out of his light, draws back, rakes
    const up = back(seg(t, 40, 210), 1.3), pull = sst(180, RAKE.from, t), go = seg(t, RAKE.from, RAKE.to + 90) ** 1.35, gone = sst(RAKE.to + 40, RAKE.to + 170, t);
    if (up > 0 && gone < 1) {
      const y = lerp(-112, -146, pull) + 262 * go, x = 6 - 26 * go + (go > 0 && go < 1 ? 0 : Math.sin(t * 0.06) * 1.5 * pull);
      S.prop(2, 'claw', x, y, 128 * up * (1 + 0.1 * pull - 0.08 * go), { rot: 0.1 + 0.08 * pull - 0.02 * go, lift: 34 * (1 - 0.6 * go), flash: 0.25 * bell(t, 40, 120, 260) + 0.6 * gone, alpha: sst(0, 0.5, up) * (1 - gone) });
      q(S.under, K.GLOW, x, y, 80, 86, 0, 0.5, 0.55 * (1 - gone), 0.4);
    }
    if (b > 0) { spray(S.over, b, 0, 0, 34, 41, 96, 520, 1.25, 0.5); motes(S.top, b, 0, 0, 22, 45, 74, 820, 0.8, 34); }
    use('gold'); arrive(t - at.dragonslayer.land + 90, 6);
    dust(t - at.dragonslayer.land);
  },
  pose(t, p) {
    const h = t - RAKE.from - 60, o = t - RAKE.open, z = o < 0 ? 0 : 0.13 * Math.sin(Math.PI * seg(t, RAKE.open, at.dragonslayer.land));
    p.s = 1 - 0.1 * bell(h, 0, 50, 240) + z - 0.07 * ring(t - at.dragonslayer.land, 0.024, 0.011);
    p.y = 9 * bell(h, 0, 60, 230); p.rot = 0.045 * bell(h, 0, 50, 220); p.x = t < 40 ? 0 : Math.sin(t * 0.075) * 1.7 * sst(60, 260, t) * sst(330, 280, t);
  },
};

// ───────────── 2. KING: the crown finds him ─────────────
const CROWN = { over: 210, rise: 230, meet: 430, drop: 545, down: 640 } as const;
const king: Scene = {
  draw(t) {
    use('gold');
    const up = eOut(seg(t, CROWN.rise, CROWN.meet)), dn = seg(t, CROWN.drop, CROWN.down) ** 2.2, b = t - CROWN.down;
    hand(t);
    if (t > 80 && t < 660) S.poly('old', OVAL, { wash: WASH.gold, amount: 0.75 * sst(130, 420, t), flash: 0.35 * dn });
    // his golden second self stands up out of the card, a size bigger, and meets the crown
    const g = 1 + 0.27 * up * (1 - dn), gy = -17 * up * (1 - dn);
    if (up > 0 && b < 120) {
      S.poly('new', OVAL, { y: gy, sx: g, sy: g, wash: WASH.gold, amount: 0.92, flash: 0.2 * bell(t, CROWN.meet - 40, CROWN.meet + 20, CROWN.meet + 160) + 0.35 * dn, alpha: sst(0, 0.35, up) * (1 - sst(0, 120, b)) });
      q(S.under, K.GLOW, 0, gy, 98 * g, 112 * g, 0, 0.55, 0.9 * up, 0.4);
    }
    // the crown
    const come = back(seg(t, 20, CROWN.over), 1.1), sit = -76 * g + gy, y = b < 0 ? lerp(lerp(-190, -140, come), sit - 8, sst(CROWN.meet - 70, CROWN.meet, t)) : -84 - 9 * Math.abs(Math.sin(b * 0.017)) * Math.exp(-b * 0.011);
    const off = sst(330, 560, b);
    if (t > 20 && off < 1) {
      S.prop(2, 'crown', 0, lerp(y, sit - 8, dn) - 10 * off, 74 * (0.7 + 0.3 * come) * (1 + 0.12 * up * (1 - dn)), { alpha: sst(20, 110, t) * (1 - off), lift: b < 0 ? 26 : 5, flash: 0.7 * bell(t, CROWN.meet - 30, CROWN.meet, CROWN.meet + 150) + 0.55 * bell(b, 0, 20, 160) + 0.7 * off, rot: b > 0 ? 0.07 * Math.exp(-b * 0.012) * Math.sin(b * 0.03) : 0 });
      const gl = bell(t, CROWN.meet - 10, CROWN.meet + 50, CROWN.meet + 170) + bell(b, 60, 130, 330);
      q(S.top, K.STAR, b < 0 ? 0 : 12, (b < 0 ? sit : -84) - 4, 40 * gl, 40 * gl, 0.3, 1, gl, 0.35, 8);
    }
    motes(S.top, t - CROWN.down - 330, 0, -88, 22, 60, 46, 460, 0, -26);
    arrive(b, 12, 1.05); dust(b);
  },
  pose(t, p) { const b = t - CROWN.down; p.s = 1 - 0.05 * sst(CROWN.rise, CROWN.meet, t) * (b < 0 ? 1 : 0) - 0.13 * ring(b, 0.021, 0.0095) * (b >= 0 ? 1 : 0); p.y = b >= 0 ? 6 * Math.exp(-b * 0.014) : 0; },
};

// ───────────── 3. UNDYING: he falls, and the hand gets him up ─────────────
const DIE = { down: 260, crack: 400, out: 430, up: 600, slam: 800 } as const;
const undying: Scene = {
  draw(t) {
    use('teal');
    const b = t - DIE.slam, dead = sst(20, DIE.down, t);
    if (b < 50) S.poly('old', OVAL, { wash: WASH.ash, amount: dead, dark: 0.62 * dead });
    // he goes out: the last light leaves his hand
    use('gold'); hand(t, 200); use('teal');
    motes(S.over, t - 90, 13, 44, 12, 14, 26, 420, 0, 46);
    for (let k = 0; k < 9; k++) { const p = seg(t, 60 + 30 * k, 460 + 30 * k); if (p > 0 && p < 1) q(S.under, K.PUFF, (R(k, 1) - 0.5) * 110, (R(k, 2) - 0.5) * 130, 26 + 24 * p, 22 + 20 * p, k, 0.18, 0.45 * Math.sin(p * Math.PI), 0, k, 0.25 + 0.4 * p, 1, p * 0.2); }
    // light breaks through the dead card, and the hand comes up through it
    const hole = back(seg(t, DIE.crack, DIE.up - 60), 0.8) * (1 - sst(DIE.slam - 40, DIE.slam + 20, t));
    if (hole > 0) { q(S.back, K.GLOW, 0, 20, 78 * hole, 74 * hole, 0, 0.5, 0.95 * hole, 0.4); q(S.over, K.HOLE, 0, 24, 46, 40, 0, 0.6, 1, 0, 9, 0.72 * hole, 1, t * 0.0008); }
    const u = back(seg(t, DIE.out, DIE.up), 1.4), grab = seg(t, DIE.up + 60, DIE.slam) ** 2.4;
    if (u > 0 && b < 90) {
      const w = lerp(58, 122, u) * (1 - 0.18 * grab), y = lerp(30, -30, u) + 32 * grab + 3 * Math.sin(t * 0.03) * u * (1 - grab), sq = 1 - 0.25 * grab;
      S.prop(2, 'hand', 0, y, w, { h: w * 1.09 * sq * (0.55 + 0.45 * u), rot: Math.PI + 0.05 * Math.sin(t * 0.045) * (1 - grab), lift: 30 * u * (1 - grab), flash: 0.5 * bell(t, DIE.out, DIE.out + 40, DIE.out + 170) + 0.6 * bell(b, -40, 20, 90), alpha: sst(0, 0.2, u) * (1 - sst(0, 90, b)) });
      for (let k = 0; k < 6; k++) q(S.top, K.PUFF, (k - 2.5) * 11, y + w * 0.46 * sq + 3 * Math.sin(t * 0.02 + k), 21, 18, k + t * 0.001, 0.62, 0.75 * u * (1 - sst(-20, 60, b)), 0.15, k, 0.2, 1, t * 0.0006);
      spray(S.top, t - DIE.out, 0, 18, 24, 31, 88, 380, 1.1);
    }
    arrive(b, 18, 1.12); motes(S.over, b, 0, 0, 26, 52, 84, 780, 0.9, 30); dust(b, 20, 1.05);
  },
  pose(t, p) {
    const b = t - DIE.slam;
    if (b < 0) { p.s = 1 - 0.13 * sst(40, DIE.down, t) + 0.05 * bell(t, DIE.out - 20, DIE.out + 40, DIE.out + 160); p.rot = -0.09 * sst(40, DIE.down, t) * (1 - sst(DIE.out, DIE.up, t)); p.y = 7 * sst(40, DIE.down, t) * (1 - sst(DIE.out, DIE.up, t)); p.x = t > DIE.crack && t < DIE.up ? Math.sin(t * 0.09) * 2 : 0; }
    else { p.s = 1 + 0.17 * Math.sin(Math.PI * seg(b, 0, 130)) - (b > 130 ? 0.08 * ring(b - 130, 0.024, 0.011) : 0); p.y = -5 * Math.sin(Math.PI * seg(b, 0, 130)); }
  },
};

// ───────────── 4. ARCHMAGE: three moons, one moon ─────────────
const MOON = { meet: 420, full: 560, away: 700, out: 900 } as const;
const HOME: readonly (readonly [number, number])[] = [[-88, -58], [88, -58], [0, -132]];
const STARS = Array.from({ length: 30 }, (_, k) => { const a = R(k, 81) * TAU, d = Math.sqrt(R(k, 82)) * 0.92; return [Math.cos(a) * d * FACE.x, Math.sin(a) * d * FACE.y, 1.3 + 2 * R(k, 83), R(k, 84) * TAU] as const; });
const archmage: Scene = {
  draw(t) {
    use('star');
    const night = sst(30, 300, t), a = seg(t, MOON.meet, MOON.full), full = eIO(a) * (1 - eIO(seg(t, MOON.full + 60, MOON.away + 60)));
    if (t < 660) { S.poly('old', OVAL, { wash: WASH.night, amount: night, dark: 0.35 * night }); for (const [x, y, z, ph] of STARS) { const g = night * (0.45 + 0.55 * Math.sin(t * 0.012 + ph)); q(S.over, K.STAR, x, y, z * 3.4, z * 3.4, ph, 1, g * (1 - full), 0.4, 2); } }
    hand(t, 200);
    const join = eIO(seg(t, 170, MOON.meet)), split = eOut(seg(t, MOON.away, MOON.out + 120)), gone = sst(MOON.out, MOON.out + 260, t);
    HOME.forEach(([hx, hy], i) => {
      const on = back(seg(t, 40 + i * 45, 190 + i * 45), 1.6), w = t < MOON.away ? (1 - join) : split * 1.02, x = hx * w, y = hy * w + Math.sin(t * 0.006 + i * 2) * 3 * w, z = 42 * on * (t < MOON.away ? 1 + 0.25 * join : 1);
      if (on <= 0 || gone >= 1 || (full > 0.02 && i < 2 && t < MOON.away)) return;
      if (t > 170 && t < MOON.meet + 20) for (let k = 1; k < 9; k++) { const j = eIO(seg(t - k * 11, 170, MOON.meet)); q(S.over, K.GLOW, hx * (1 - j), hy * (1 - j), 13 - k, 13 - k, 0, 0.75, 0.3 * join * (1 - k / 9), 0.4, k); }
      q(S.over, K.GLOW, x, y, z * 0.95, z * 0.95, 0, 0.62, 0.8 * on * (1 - gone), 0.45);
      if (full <= 0.02 || t >= MOON.away) S.prop(2, 'moon', x, y, z, { lift: 24 * w, alpha: Math.min(1, on) * (1 - gone), flash: 0.6 * bell(t, MOON.meet - 60, MOON.meet, MOON.meet + 60) + 0.5 * gone, rot: i });
    });
    // lined up they are one great moon, and it passes over him
    if (t > MOON.meet - 10 && t < MOON.away + 30) {
      const z = lerp(52, 176, full);
      q(S.under, K.GLOW, 0, 0, z * 0.95 + 20, z * 0.95 + 24, 0, 0.6, 0.95 * Math.max(full, 0.3), 0.4);
      S.prop(2, 'moon', 0, 0, z, { flash: 0.35 * bell(t, MOON.meet - 10, MOON.meet + 30, MOON.meet + 130) + 0.35 * bell(t, MOON.full, MOON.full + 40, MOON.away), lift: 20, rot: 0.3 + t * 0.0006, alpha: 1 - sst(MOON.away - 10, MOON.away + 30, t) });
    }
    spray(S.top, t - MOON.meet, 0, 0, 22, 24, 92, 340, 1);
    for (let k = 0; k < 12; k++) { const g = bell(t, MOON.away + 20 + k * 26, MOON.away + 110 + k * 26, MOON.away + 330 + k * 26), an = R(k, 91) * TAU; q(S.over, K.STAR, Math.cos(an) * (50 + 30 * R(k, 92)), Math.sin(an) * (66 + 30 * R(k, 92)), 13 * g, 13 * g, k, 1, g, 0.4, k); }
    arrive(t - MOON.away, 24); dust(t - at.archmage.land, 12);
  },
  pose(t, p) { const b = t - MOON.away; p.s = 1 - 0.06 * sst(200, MOON.full, t) * (b < 0 ? 1 : 0) + (b < 0 ? 0 : 0.15 * Math.sin(Math.PI * seg(b, 0, 200)) - 0.06 * (1 - seg(b, 0, 60))) - (b > 200 ? 0.06 * ring(b - 200, 0.024, 0.011) : 0); p.y = b > 0 ? -7 * Math.sin(Math.PI * seg(b, 0, 200)) : 0; },
};

// ───────────── 5. MERCHANT PRINCE: heads ─────────────
const TOSS = { go: 170, down: 860, turns: 3 } as const;
/** How far round it has turned, in whole turns. */
const spin = (t: number): number => { const v = seg(t, TOSS.go, TOSS.down - 20); return TOSS.turns * (v < 0.9 ? v * 1.045 : lerp(0.9405, 1, eOut((v - 0.9) / 0.1))); };
const tossed = (t: number): number => Math.sin(Math.PI * seg(t, TOSS.go, TOSS.down));
const merchantprince: Scene = {
  draw(t) {
    use('gold');
    const b = t - TOSS.down, h = tossed(t), s = 1 + 0.42 * h, c = Math.cos(spin(t) * TAU), y = -34 * h;
    hand(t, 240);
    if (b < 0 && c < 0.12) { const w = Math.max(0.07, Math.abs(c)); S.prop(1, 'coin', 0, y, 150 * s * w, { h: 152 * s, lift: 60 * h, flash: 0.75 * bell(-c, 0.55, 0.8, 0.98) }); }
    if (h > 0.05 && Math.abs(c) < 0.45) { const g = 1 - Math.abs(c) / 0.45; q(S.over, K.GLOW, 0, y, 16 + 20 * g, 92 * s, 0, 0.85, 0.8 * g, 0.5); q(S.over, K.STAR, 0, y - 62 * s, 40 * g, 40 * g, 0.4, 1, g, 0.35, 6); }
    if (h > 0) q(S.under, K.GLOW, 0, y, 104 * s, 112 * s, 0, 0.5, 0.65 * h, 0.4);
    spray(S.under, t - TOSS.go, 0, 40, 18, 17, 62, 320, 1, 0.8);
    motes(S.over, t - 300, 0, -20, 20, 33, 84, 560, 0.5, -30);
    arrive(b, 30, 1.1); dust(b, 20);
    // the glint that runs across him as he settles
    const g = seg(t, TOSS.down + 110, TOSS.down + 330);
    if (g > 0 && g < 1) { const x = lerp(-56, 56, g), l = 66 * Math.sqrt(Math.max(0, 1 - (x / 60) ** 2)); slash(S.over, x + 12, -l, x - 12, l, 9, 1, 0.7 * Math.sin(g * Math.PI), 0, 7, 0); }
  },
  pose(t, p) {
    const b = t - TOSS.down, h = tossed(t);
    p.s = 1 - 0.09 * bell(t, 20, 130, 190) + 0.42 * h - (b >= 0 ? 0.12 * ring(b, 0.024, 0.0095) : 0); p.y = -34 * h + 5 * bell(t, 20, 130, 190);
    if (t > TOSS.go && b < 0) { const c = Math.cos(spin(t) * TAU); p.sx = Math.max(0.03, Math.abs(c)); p.a = c < 0.05 ? 0 : 1; }
    p.rot = b >= 0 ? 0.05 * Math.exp(-b * 0.012) * Math.sin(b * 0.035) : 0;
  },
};

// ───────────── 6. BARD: one chord ─────────────
const CHORD = { on: 40, pluck: 330, gap: 46, all: 560 } as const;
const STRING = [-46, -23, 0, 23, 46] as const;
const BANDS = strips(0.1, 0.995, STRING.map((d) => d * 0.995));
const plucked = (i: number): number => CHORD.pluck + i * CHORD.gap;
const bard: Scene = {
  draw(t) {
    use('gold');
    const b = t - CHORD.all;
    hand(t, 220);
    if (t > 180) BANDS.forEach((p, i) => {
      // each strip of the painting shakes with the strings beside it, then the chord throws it clear
      const near = Math.max(0, t - plucked(Math.max(0, i - 1))), sh = Math.sin(near * 0.16) * 7 * Math.exp(-near * 0.006) * (t > plucked(Math.max(0, i - 1)) ? 1 : 0), go = eOut(seg(t, CHORD.all, CHORD.all + 260)), side = i % 2 ? 1 : -1;
      S.poly('old', p, { x: sh + side * 74 * go, alpha: 1 - sst(CHORD.all + 20, CHORD.all + 210, t), flash: 0.16 * bell(near, 1, 30, 150) + 0.25 * go, wash: WASH.gold, amount: go });
    });
    STRING.forEach((d, i) => {
      const on = eOut(seg(t, CHORD.on + i * 24, CHORD.on + 150 + i * 24)), k = t - plucked(i), am = k > 0 ? 13 * Math.exp(-k * 0.0048) : 0, off = 1 - sst(CHORD.all + 130, CHORD.all + 400, t), L = 78;
      if (on <= 0 || off <= 0) return;
      const f = (v: number): readonly [number, number] => { const x = lerp(-L, lerp(-L, L, on), v), u = (x + L) / (2 * L); return [x, d - x * 0.1 + Math.sin(u * Math.PI) * am * Math.sin(k * 0.085) + Math.sin(u * TAU * 1.5) * am * 0.3 * Math.sin(k * 0.13)]; };
      const lit = Math.min(1, am / 8);
      thread(S.over, 25, f, 17 + 9 * lit, 0.8 * off, i * 3 + 1, t * 0.003, 0.62);
      thread(S.over, 25, f, 8 + 6 * lit, off, i * 3, t * 0.004);
      if (k > 0 && k < 200) { const g = 1 - k / 200; q(S.over, K.GLOW, 0, d, 40, 15, -0.1, 0.9, g, 0.5); q(S.top, K.STAR, 20 - i * 10, d, 34 * g, 34 * g, k * 0.004, 1, g, 0.35, i); spray(S.top, k, 20 - i * 10, d, 7, i * 5 + 11, 40, 240, 0.9); }
      if (on < 1) q(S.over, K.GLOW, f(1)[0], f(1)[1], 12, 12, 0, 1, 1, 0.35);
    });
    // the sound goes out over the table in three waves
    for (let k = 0; k < 3; k++) { const p = seg(t, CHORD.all + k * 95, CHORD.all + 420 + k * 95); if (p > 0 && p < 1) q(S.under, K.SHOCK, 0, 0, 62 + 88 * eOut(p), 78 + 84 * eOut(p), 0, 0.75, (0.95 - 0.2 * k) * (1 - p) ** 1.3, 0.4, k + 3, 0.04, 0.1, 0.1); }
    if (b > 0) { q(S.under, K.GLOW, 0, 0, 120, 136, 0, 0.55, Math.exp(-b * 0.005), 0.4); spray(S.over, b, 0, 0, 24, 47, 66, 440, 1, 1); motes(S.over, b, 0, 0, 20, 51, 70, 800, 1, 24); }
    dust(t - at.bard.land + 80, 12);
  },
  pose(t, p) {
    const b = t - CHORD.all; let k = 0;
    for (let i = 0; i < 5; i++) { const n = t - plucked(i); if (n > 0) k += Math.sin(n * 0.09) * Math.exp(-n * 0.014) * (i % 2 ? 1 : -1); }
    p.x = 1.8 * k; p.rot = 0.018 * k;
    if (b > 0) { p.s = 1 + 0.13 * Math.exp(-b * 0.0062) * Math.abs(Math.cos(b * 0.0157)); p.rot += 0.055 * Math.exp(-b * 0.0055) * Math.sin(b * 0.0157); p.y = -8 * Math.exp(-b * 0.0062) * Math.abs(Math.sin(b * 0.0157)); }
  },
};

// ───────────── 7. AVENGER: under the wing ─────────────
const WING = { over: 400, open: 590, wide: 800 } as const;
const avenger: Scene = {
  draw(t) {
    use('gold');
    const f = eIO(seg(t, 60, WING.over)), o = back(seg(t, WING.open, WING.wide), 0.7), gone = sst(WING.wide - 20, WING.wide + 190, t), b = t - WING.open;
    hand(t);
    if (gone < 1 && t > 50) {
      // it turns at the shoulder, above his left: folds down over the card, then is thrown open
      const rot = lerp(-1.15, 0.86, f) + 0.025 * Math.sin(seg(t, WING.over, WING.open) * Math.PI) - 1.75 * o, z = lerp(150, 226, f) * (1 + 0.12 * o), a = sst(50, 160, t) * (1 - gone);
      q(S.under, K.GLOW, 0, 0, 118, 132, 0, 0.55, 0.8 * f * (1 - gone), 0.4);
      S.prop(2, 'wing', -38, -84, z, { h: z * 0.735, rot, ax: 0.1, ay: 0.14, lift: 22 + 24 * (1 - f) + 26 * o, alpha: a, flash: 0.3 * bell(t, WING.over - 60, WING.over + 20, WING.open) + 0.55 * bell(t, WING.open - 60, WING.open + 40, WING.wide) + 0.3 * gone });
      if (t > WING.over - 60 && t < WING.open + 80) { const g = bell(t, WING.over - 60, WING.over + 90, WING.open + 80); q(S.top, K.GLOW, 2, 2, 70, 86, 0, 0.7, 0.55 * g, 0.55); }
    }
    spray(S.over, t - WING.over + 10, 0, 0, 18, 8, 54, 300, 0.9, 1);
    if (b > 0) {
      arrive(b - 40, 36, 1.1);
      for (let k = 0; k < 7; k++) {
        const p = seg(b, 20 + k * 22, 760 + k * 45);
        if (p <= 0 || p >= 1) continue;
        const a = -2.5 + k * 0.62, d = 44 + 70 * eOut(p) * (0.6 + 0.6 * R(k, 5)), sw = Math.sin(p * 9 + k * 2);
        S.prop(2, 'feather', Math.cos(a) * d * 1.05 + sw * 9, Math.sin(a) * d * 0.9 + 56 * p * p, 27 + 9 * R(k, 6), { rot: k * 1.3 + sw * 0.5 + p * 1.2, alpha: sst(0, 0.12, p) * sst(1, 0.6, p), lift: 16 * (1 - p), flash: 0.25 });
      }
    }
    dust(t - at.avenger.land, 16);
  },
  pose(t, p) { const b = t - WING.open; p.s = 1 - 0.07 * bell(t, WING.over - 70, WING.over, WING.open + 10) + (b > 0 ? 0.17 * Math.sin(Math.PI * seg(b, 0, 270)) : 0) - (b > 270 ? 0.07 * ring(b - 270, 0.024, 0.011) : 0); p.y = b > 0 ? -9 * Math.sin(Math.PI * seg(b, 0, 270)) : 0; },
};

// ───────────── 8. INVENTOR: three blows ─────────────
const BLOWS = [300, 450, 650] as const;
const PLATES = ((): Poly[] => { const l = cut(OVAL, 0.94, 0.34, -4), r = cut(OVAL, -0.94, -0.34, 4); return [l, cut(r, 0.3, 0.954, -2), cut(r, -0.3, -0.954, 2)]; })();
const PLATE_AT = PLATES.map(middle);
const TARGET = [[-20, 10], [22, -30], [18, 30]] as const;
const inventor: Scene = {
  draw(t) {
    use('gold');
    hand(t, 200);
    const inn = (a: number): number => back(seg(t, a, a + 150), 1.7), out = seg(t, 780, 900) ** 2;
    let kick = 0;
    for (const h of BLOWS) kick += bell(t, h - 10, h + 14, h + 120);
    if (t > 170) PLATES.forEach((p, i) => {
      const k = t - BLOWS[i]!, [cx, cy] = PLATE_AT[i]!, u = eOut(seg(k, 0, 420)), dx = i === 0 ? -1 : 1, dy = i === 1 ? -0.7 : 0.55;
      let j = 0;
      for (const h of BLOWS) if (t > h && k < 0) j += Math.sin((t - h) * 0.12) * Math.exp(-(t - h) * 0.014);
      if (k < 420) S.poly('old', p, { x: dx * 62 * u + j * 2.4, y: dy * 40 * u + 30 * u * u, rot: (dx * 0.9 + cy * 0.004 + cx * 0) * u + j * 0.02, sx: 1 - 0.3 * u, sy: 1 - 0.3 * u, flash: 0.3 * bell(k, 0, 24, 190), alpha: 1 - sst(150, 400, k) });
    });
    // the hammer: up, down, three times, the last one the biggest
    const ham = inn(110) * (1 - out);
    if (ham > 0) {
      let r = 0.42, X = 0, Y = 0, w = 0;
      BLOWS.forEach((h, i) => { const prev = i ? BLOWS[i - 1]! : 120, up = sst(prev + 40, h - 62, t), dn = seg(t, h - 62, h) ** 2.4, off = sst(h + 40, h + 110, t) * (i < 2 ? 1 : 0.6), v = up * (1 - off); if (v > 0) { r = lerp(0.42 + 0.3 * v * (1 + 0.4 * i), -0.42, dn * (t < h + 40 ? 1 : 1 - off)); } const on = sst(prev + 30, h - 40, t); X = lerp(X, TARGET[i]![0], on); Y = lerp(Y, TARGET[i]![1], on); w += dn * (1 - off); });
      S.prop(2, 'armhammer', lerp(70, 105, ham) + X, lerp(40, 52, ham) + Y, 128 * (0.5 + 0.5 * ham), { rot: r, ax: 0.88, ay: 0.86, lift: 34 * (1 - Math.min(1, w)) + 4, alpha: Math.min(1, ham * 1.6) });
    }
    BLOWS.forEach((h, i) => {
      const k = t - h, [x, y] = TARGET[i]!, z = 1 + 0.35 * i;
      if (k < 0 || k > 460) return;
      const f = Math.exp(-k * 0.013);
      q(S.top, K.STAR, x, y, (40 + 26 * eOut(k / 140)) * z, (40 + 26 * eOut(k / 140)) * z, 0.4 + i, 1, f, 0.35, i + 4); q(S.top, K.GLOW, x, y, 46 * z, 46 * z, 0, 0.75, f, 0.5);
      spray(S.top, k, x, y, 16 + 8 * i, i * 9 + 2, 78 * z, 340, 1.15, 0, 0, TAU, 60);
    });
    if (kick > 0) q(S.under, K.GLOW, 0, 0, 108, 124, 0, 0.5, 0.7 * Math.min(1, kick), 0.4);
    arrive(t - BLOWS[2], 42); dust(t - BLOWS[2], 18); dust(t - at.inventor.land, 10);
  },
  pose(t, p) {
    p.s = 1;
    BLOWS.forEach((h, i) => { const k = t - h; if (k < 0) return; p.s -= (0.05 + 0.035 * i) * ring(k, 0.03, 0.014); p.rot += [-0.05, 0.045, -0.03][i]! * Math.exp(-k * 0.013) * Math.cos(k * 0.025); p.y += (3 + 2 * i) * Math.exp(-k * 0.02); });
    const k = t - BLOWS[2]; if (k > 0) { p.s += 0.13 * Math.sin(Math.PI * seg(k, 60, 230)); p.y -= 7 * Math.sin(Math.PI * seg(k, 60, 230)); }
  },
};

// ───────────── 9. WARLORD: the pack runs into him ─────────────
const PACK: readonly { go: number; hit: number; y0: number; id: 'wolf1' | 'wolf2'; w: number }[] = [{ go: 40, hit: 330, y0: 116, id: 'wolf1', w: 116 }, { go: 170, hit: 460, y0: 98, id: 'wolf1', w: 104 }, { go: 330, hit: 680, y0: 124, id: 'wolf2', w: 146 }];
const HOWL = 700;
const warlord: Scene = {
  draw(t) {
    use('gold');
    hand(t, 240);
    PACK.forEach((c, i) => {
      const u = seg(t, c.go, c.hit), k = t - c.hit, big = i === 2 ? 1 : 0.72;
      if (u > 0 && k < 40) {
        // along the table below the row, then up and into him
        const P = (v: number): readonly [number, number] => [lerp(-330, -4, v), lerp(c.y0, 4, sst(0.52, 1, v)) - (i === 2 ? 46 : 16) * Math.sin(Math.PI * seg(v, 0.45, 1)) - 7 * Math.abs(Math.sin(v * 13 + i))], [x, y] = P(u), [X, Y] = P(Math.min(1, u + 0.02)), sink = sst(0.86, 1, u);
        for (let n = 1; n < 12; n++) { const v = u - n * 0.022; if (v <= 0) break; const [gx, gy] = P(v); q(S.over, K.GLOW, gx - 20, gy, (26 - n * 1.6) * big, (17 - n) * big, 0, 0.62, 0.42 * (1 - n / 12), 0.4, n); q(S.over, K.SPARK, gx - 30, gy + (R(n, i) - 0.5) * 34, 13, 2, 0, 0.9, 0.6 * (1 - n / 12), 0.4, n); }
        S.prop(2, c.id, x, y, c.w * (1 - 0.35 * sink), { rot: Math.atan2(Y - y, X - x) * 0.55 + 0.05 * Math.sin(u * 26), alpha: sst(0, 0.12, u) * (1 - sst(0, 40, k)), lift: 14, flash: 0.15 + 0.7 * sink });
      }
      if (k > 0) { const f = Math.exp(-k * 0.011); q(S.over, K.GLOW, -8, 0, 62 * big, 70 * big, 0, 0.75, 0.8 * f, 0.5); q(S.over, K.STAR, -8, 0, 62 * big, 62 * big, i, 1, f, 0.35, i + 2); spray(S.top, k, -10, 0, 14 + 8 * i, i * 9 + 3, 78 * big, 340, 1, 0, 0, 2.2); }
    });
    if (t > 240 && t < HOWL + 20) S.poly('old', OVAL, { wash: WASH.gold, amount: 0.3 * sst(320, 400, t) + 0.3 * sst(450, 520, t) + 0.4 * sst(600, 680, t), flash: 0.2 * bell(t, 325, 345, 450) + 0.22 * bell(t, 455, 475, 600) + 0.62 * sst(640, 690, t) });
    // he throws his head back: the howl goes out
    for (let k = 0; k < 3; k++) { const p = seg(t, HOWL + 40 + k * 85, HOWL + 480 + k * 85); if (p > 0 && p < 1) q(S.under, K.SHOCK, 0, 0, 62 + 96 * eOut(p), 78 + 92 * eOut(p), 0, 0.72, (0.95 - 0.2 * k) * (1 - p) ** 1.3, 0.4, k + 1, 0.05, 0.12, 0.3); }
    const b = t - HOWL; if (b > 0) { q(S.under, K.GLOW, 0, 0, 124, 140, 0, 0.55, Math.exp(-b * 0.0045), 0.4); motes(S.over, b, 0, 0, 22, 61, 82, 800, 1, 26); spray(S.over, b, 0, 0, 24, 65, 70, 440, 1, 1); }
    dust(t - at.warlord.land, 18);
  },
  pose(t, p) {
    p.s = 1;
    PACK.forEach((c, i) => { const k = t - c.hit; if (k > 0) { p.x += [7, 8, 13][i]! * Math.exp(-k * 0.013) * Math.cos(k * 0.016); p.rot += [0.03, 0.035, 0.05][i]! * Math.exp(-k * 0.014); p.s += 0.03 * Math.exp(-k * 0.02); } });
    const b = t - HOWL; if (b > 0) { const h = Math.sin(Math.PI * seg(b, 0, 260)); p.s += 0.16 * h - (b > 260 ? 0.07 * ring(b - 260, 0.024, 0.011) : 0); p.y = -10 * h; p.rot -= 0.05 * h; }
  },
};

// ───────────── 10. GEM BARON: struck open ─────────────
const STRIKE = { grown: 290, hit: 500, burst: 620 } as const;
const SEEDS: readonly (readonly [number, number])[] = [[-6, 4], [-30, -8], [22, -6], [-14, -34], [14, -36], [-2, -60], [38, -28], [-38, -34], [-34, 26], [-12, 34], [16, 28], [40, 20], [2, 58], [-24, 56], [26, 54]];
const GEMS = shatter(SEEDS), GEM_AT = GEMS.map(middle);
const gembaron: Scene = {
  draw(t) {
    use('ruby');
    const b = t - STRIKE.burst;
    use('gold'); hand(t); use('ruby');
    if (t > 60 && t < 420) S.poly('old', OVAL, { wash: WASH.ash, amount: 0 });
    // rubies close over him, from his hand outward
    GEMS.forEach((p, i) => {
      const [cx, cy] = GEM_AT[i]!, wait = 50 + Math.hypot(cx - 13, cy - 44) * 1.5, on = back(seg(t, wait, wait + 110), 1.8), L = 420 + 260 * R(i, 7), v = clamp(b / L);
      if (on <= 0 || v >= 1) return;
      const a = Math.atan2(cy - 4, cx + 6), far = eOut(v) * (58 + 78 * R(i, 8));
      S.poly('skin', p, { x: b > 0 ? Math.cos(a) * far : 0, y: b > 0 ? Math.sin(a) * far + 62 * v * v : (t > STRIKE.hit ? (R(i, 9) - 0.5) * 3 : 0), rot: b > 0 ? (R(i, 10) - 0.5) * 5 * v : 0, sx: on * (1 - 0.35 * v), sy: on * (1 - 0.35 * v), flash: 0.28 * bell(t, wait, wait + 60, wait + 180) + 0.2 * bell(t, STRIKE.hit - 6, STRIKE.hit + 16, STRIKE.burst + 60) + (b > 0 ? 0.3 * Math.max(0, Math.sin(b * 0.03 + i * 2)) * (1 - v) : 0), alpha: 1 - sst(0.62, 1, v) });
      if (b < 0 && on < 1) q(S.over, K.GLOW, cx, cy, 16, 16, 0, 0.8, 0.8 * (1 - on), 0.4, i);
    });
    // light in the cracks, from where the point went in
    const crack = eOut(seg(t, STRIKE.hit, STRIKE.hit + 90)) * (1 - sst(0, 90, b));
    if (crack > 0) for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.3, l = (44 + 26 * R(k, 3)) * crack; thread(S.over, 7, (v, i) => [-6 + Math.cos(a) * l * v + (i % 2 ? 4 : -4) * Math.sin(a) * v, 4 + Math.sin(a) * l * v * 1.2 + (i % 2 ? -4 : 4) * Math.cos(a) * v], 5.5, crack, k, t * 0.004); }
    // the pickaxe
    const inn = back(seg(t, 190, 350), 1.3), dn = seg(t, STRIKE.hit - 72, STRIKE.hit) ** 2.4, off = sst(STRIKE.burst - 10, STRIKE.burst + 110, t);
    if (inn > 0 && off < 1) { const kb = t > STRIKE.hit ? 0.06 * Math.exp(-(t - STRIKE.hit) * 0.03) : 0; S.prop(2, 'pick', lerp(118, 84, inn), lerp(74, 62, inn), 132, { rot: lerp(0.35 + 0.42 * sst(330, STRIKE.hit - 80, t), -0.2, dn) + kb + 0.5 * off, ax: 0.93, ay: 0.95, lift: 36 * (1 - dn) + 4, alpha: Math.min(1, inn * 1.5) * (1 - off), flash: 0.4 * bell(t, STRIKE.hit - 10, STRIKE.hit + 10, STRIKE.hit + 90) }); }
    const k = t - STRIKE.hit;
    if (k > 0) { use('gold'); const f = Math.exp(-k * 0.016); q(S.top, K.STAR, -6, 4, 62, 62, 0.3, 1, f, 0.35, 5); spray(S.top, k, -6, 4, 18, 13, 70, 300, 1.1); use('ruby'); }
    if (b > 0) { spray(S.over, b, 0, 0, 40, 21, 118, 520, 1.35, 0.3, 0, TAU, 60); motes(S.top, b, 0, 0, 20, 25, 90, 780, 0.8, 0); }
    arrive(b, 48, 1.12); dust(t - at.gembaron.land, 16);
  },
  pose(t, p) { const k = t - STRIKE.hit, b = t - STRIKE.burst; p.s = 1 + 0.02 * sst(100, STRIKE.grown, t) - 0.09 * bell(k, 0, 24, 130) + (b > 0 ? 0.16 * Math.sin(Math.PI * seg(b, 0, 220)) : 0) - (b > 220 ? 0.07 * ring(b - 220, 0.024, 0.011) : 0); p.x = -4 * bell(k, 0, 24, 140) + (k > 40 && b < 0 ? Math.sin(t * 0.13) * 1.8 : 0); p.y = 4 * bell(k, 0, 24, 140) - (b > 0 ? 8 * Math.sin(Math.PI * seg(b, 0, 220)) : 0); },
};

// ───────────── 11. INNKEEPER: filled to the top, down in two ─────────────
const POUR = { full: 460, gulp1: 610, gulp2: 790, empty: 940 } as const;
/** Where the top of the ale is: the bottom is 72, the top -72. */
const level = (t: number): number => { const up = 1 - (1 - seg(t, 60, POUR.full)) ** 1.6, d1 = eIO(seg(t, POUR.gulp1, POUR.gulp1 + 120)), d2 = eIO(seg(t, POUR.gulp2, POUR.empty)); return lerp(74, -72, up) + 66 * d1 + 86 * d2; };
const innkeeper: Scene = {
  draw(t) {
    use('ale');
    const y = level(t), b = t - POUR.empty, wob = 3 * Math.sin(t * 0.021) * (t < POUR.full + 80 ? 1 : 0.6), half = FACE.x * Math.sqrt(Math.max(0, 1 - (y / 74) ** 2));
    use('gold'); hand(t); use('ale');
    if (t > 400 && t < 590 && y > -70) S.poly('old', cut(OVAL, 0, 1, y), {});
    if (t > 60 && b < 0) {
      if (t < 540) S.poly('old', OVAL, {});
      const tilt = wob * 0.012;
      S.poly('skin', cut(OVAL, tilt, -1, -y), { flash: 0.12 * bell(t, POUR.full - 60, POUR.full, POUR.full + 120) });
      for (let k = 0; k < 22; k++) { const p = (t / (520 + 380 * R(k, 1)) + R(k, 2)) % 1, by = lerp(74, y, p), bx = (R(k, 3) - 0.5) * 92 + Math.sin(p * 9 + k) * 3; if (by > y + 4 && (bx / FACE.x) ** 2 + (by / FACE.y) ** 2 < 0.9) q(S.over, K.GLOW, bx, by, 2.2 + 2.4 * R(k, 4), 2.2 + 2.4 * R(k, 4), 0, 0.9, 0.75, 0.3, k); }
      q(S.over, K.GLOW, 0, y + 7, half + 12, 9, tilt, 0.85, 0.7, 0.45);
      // the head of foam rides on it, and runs over the rim when he is full
      const ov = sst(POUR.full - 90, POUR.full + 20, t) * (1 - sst(POUR.gulp1, POUR.gulp1 + 90, t)), w = Math.max(76, half * 2 + 14) + 30 * ov;
      S.prop(1, 'foam', 0, y - 2 + 6 * ov, w, { h: Math.min(46, w * 0.44) * (1 + 0.18 * ov), rot: tilt * 2, lift: 4 + 6 * ov, alpha: sst(70, 150, t) });
      if (ov > 0) for (let k = 0; k < 10; k++) { const p = clamp((t - POUR.full + 60 - k * 14) / 380), a = -Math.PI / 2 + (k - 4.5) * 0.33; if (p > 0 && p < 1) q(S.over, K.GLOW, Math.cos(a) * (58 + 34 * eOut(p)), Math.sin(a) * (74 + 24 * eOut(p)) + 72 * p * p, 5 * (1 - p * 0.5), 6 * (1 - p * 0.5), 0, 0.98, 0.95 * (1 - p), 0.05, k); }
    }
    if (b > 0) {
      for (let k = 0; k < 14; k++) { const p = b / (360 + 220 * R(k, 5)); if (p < 1) { const a = R(k, 6) * TAU; q(S.over, K.PUFF, Math.cos(a) * (46 + 40 * eOut(p)), Math.sin(a) * (60 + 40 * eOut(p)), 13 + 8 * p, 12 + 7 * p, a, 1, 0.9 * (1 - p), 0, k, 0.1 + 0.6 * p, 1, p * 0.2); } }
      spray(S.over, b, 0, 0, 26, 33, 84, 460, 1.1, 0.9, 0, TAU, 70);
    }
    use('gold'); arrive(b, 54, 1.08); dust(t - at.innkeeper.land, 18);
  },
  pose(t, p) { const b = t - POUR.empty, g1 = bell(t, POUR.gulp1 - 40, POUR.gulp1 + 50, POUR.gulp1 + 170), g2 = bell(t, POUR.gulp2 - 40, POUR.gulp2 + 60, POUR.gulp2 + 170); p.s = 1 + 0.05 * sst(80, POUR.full, t) * (1 - sst(POUR.gulp1, POUR.empty, t)) + 0.05 * g1 + 0.07 * g2 + (b > 0 ? 0.1 * Math.sin(Math.PI * seg(b, 0, 110)) : 0) - (b > 110 ? 0.09 * ring(b - 110, 0.024, 0.0105) : 0); p.rot = 0.012 * Math.sin(t * 0.02) * sst(60, 200, t) * (b < 0 ? 1 : 0) - 0.07 * g1 - 0.09 * g2; p.y = -5 * (g1 + g2); },
};

// ───────────── 12. WORLD EATER: swallowed ─────────────
const BITE = { wide: 270, shut: 420, chew: [560, 700] as const, open: 850, out: 960 } as const;
const worldeater: Scene = {
  draw(t) {
    use('maw');
    const b = t - BITE.open, o = eOut(seg(t, 40, BITE.wide)), sh = seg(t, BITE.wide + 60, BITE.shut) ** 2.6, op = eOut(seg(t, BITE.open, BITE.out)), gone = sst(BITE.out + 40, BITE.out + 200, t);
    let chew = 0;
    for (const c of BITE.chew) chew += bell(t, c - 80, c - 30, c);
    use('gold'); hand(t, 200); use('maw');
    if (gone < 1 && o > 0) {
      const gap = (lerp(40, 92, o) * (1 - sh) + 15 * chew) + 84 * op, z = lerp(150, 206, o) * (1 + 0.06 * op) * (1 - 0.05 * sh * (1 - op)), al = sst(40, 120, t) * (1 - gone), dark = Math.min(1, sst(80, 260, t)) * (1 - sst(0, 120, b));
      q(S.back, K.DARK, 0, 0, 104, lerp(84, 58, sh), 0, 0, 0.94 * dark * sh, 0); q(S.back, K.DARK, 0, 0, 92, 50, 0, 0, 0.9 * dark * sh, 0);
      q(S.back, K.GLOW, 0, 0, 78, 34 + gap * 0.5, 0, 0.42, 0.85 * sh * (1 - op) , 0.35);
      q(S.under, K.GLOW, 0, 0, 128, 96 + gap * 0.5, 0, 0.36, 0.8 * al, 0.3);
      S.prop(2, 'jawbottom', 0, gap + 22, z, { alpha: al, lift: 16, rot: 0.04 * chew, flash: 0.2 * bell(t, BITE.shut - 10, BITE.shut + 14, BITE.shut + 120) });
      S.prop(2, 'jawtop', 0, -gap - 20, z * 1.07, { alpha: al, lift: 20, rot: -0.05 * chew, flash: 0.2 * bell(t, BITE.shut - 10, BITE.shut + 14, BITE.shut + 120) });
    }
    for (const [i, c] of [BITE.shut, ...BITE.chew].entries()) { const k = t - c; if (k > 0) { use(i ? 'maw' : 'gold'); spray(S.top, k, 0, 0, 20 - 5 * i, i * 9 + 4, 96 - 18 * i, 330, 1, 0.35, 0, TAU, 40); use('maw'); } }
    if (b > 0) { spray(S.over, b, 0, 0, 34, 41, 104, 500, 1.25, 0.6); motes(S.over, b, 0, 0, 20, 44, 88, 820, 0.8, 20); }
    arrive(b - 40, 60, 1.15); dust(t - at.worldeater.land, 20); dust(t - BITE.shut, 12, 0.8);
  },
  pose(t, p) {
    const eat = seg(t, BITE.wide + 40, BITE.shut) ** 1.5, b = t - BITE.open, u = seg(t, BITE.open + 10, BITE.open + 170);
    if (b < 0) { p.s = 1 - 0.09 * sst(80, BITE.wide, t) - 0.5 * eat; p.a = 1 - sst(0.72, 1, eat); p.x = Math.sin(t * 0.09) * 2 * sst(80, 200, t) * (1 - eat); }
    else { p.a = sst(0, 0.25, u); p.s = lerp(0.42, 1, back(u, 2.6)) - (b > 240 ? 0.07 * ring(b - 240, 0.024, 0.011) : 0); }
  },
};

// ───────────── END OF TURN: one more page ─────────────
const page: Scene = {
  draw(t) {
    use('gold');
    const b = t - PAGE.land, u = seg(t, 0, PAGE.land), d = eIO(u), sw = Math.sin(u * Math.PI * 2) * (1 - u), burn = sst(0, 130, b);
    q(S.over, K.GLOW, 13, 44, 26, 24, 0, 0.7, 0.75 * sst(120, PAGE.land, t) * (1 - sst(0, 260, b)), 0.5);
    if (burn < 1) {
      const x = lerp(46, 6, d) + 26 * sw, y = lerp(-104, 14, d), z = lerp(50, 60, d) * (1 - 0.1 * sst(0, 60, b)) * (1 - 0.35 * burn);
      S.prop(2, 'page', x, y, z * (0.72 + 0.28 * Math.abs(Math.cos(u * 5.2))), { h: z * 1.345, rot: 0.5 * sw + 0.08 * (1 - d), lift: 34 * (1 - d), alpha: sst(0, 0.18, u) * (1 - burn), flash: 0.95 * sst(-10, 130, b) });
      if (u < 1) for (let k = 1; k < 8; k++) { const v = u - k * 0.05; if (v <= 0) break; const e = eIO(v), s2 = Math.sin(v * Math.PI * 2) * (1 - v); q(S.over, K.GLOW, lerp(46, 6, e) + 26 * s2 + (R(k, 1) - 0.5) * 30, lerp(-104, 14, e) - 14, 4 - k * 0.35, 4 - k * 0.35, 0, 0.9, 0.7 * (1 - k / 8), 0.4, k); }
    }
    if (b > 0) {
      const f = Math.exp(-b * 0.0068);
      q(S.under, K.GLOW, 0, 0, 100, 116, 0, 0.52, 0.85 * f, 0.4); q(S.over, K.STAR, 8, 28, 56 + 24 * eOut(b / 200), 56 + 24 * eOut(b / 200), 0.3, 1, 0.9 * Math.exp(-b * 0.011), 0.35, 9);
      // its light runs down into his two numbers
      for (const s of [-1, 1]) { const v = eIO(seg(b, 0, PAGE.hit - PAGE.land)), hx = s * 44, x = lerp(6, hx, v), y = lerp(16, 50, v) - 16 * Math.sin(v * Math.PI); if (v > 0 && v < 1) { q(S.top, K.GLOW, x, y, 12, 12, 0, 1, 1, 0.35); for (let k = 1; k < 7; k++) { const w = Math.max(0, v - k * 0.07); q(S.top, K.GLOW, lerp(6, hx, w), lerp(16, 50, w) - 16 * Math.sin(w * Math.PI), 9 - k, 9 - k, 0, 0.8, 0.6 * (1 - k / 7), 0.4, k); } } const g = bell(b, 100, 150, 380); q(S.top, K.STAR, hx, 50, 34 * g, 34 * g, 0.3, 1, 0.8 * g, 0.35, s + 4); spray(S.top, b - 130, hx, 50, 7, 5 + s, 28, 260, 0.8); }
      motes(S.over, b, 6, 14, 14, 9, 52, 480, 0, 22);
    }
  },
  pose(t, p) { const b = t - PAGE.land; p.s = b < 0 ? 1 : 1 - 0.055 * Math.exp(-b * 0.02) + 0.05 * Math.sin(Math.PI * seg(b, 40, 240)); p.y = b < 0 ? 0 : 3 * Math.exp(-b * 0.02); },
};

const SCENES: Readonly<Record<FableScene, Scene>> = { dragonslayer, king, undying, archmage, merchantprince, bard, avenger, inventor, warlord, gembaron, innkeeper, worldeater, page };
export const fableEnd = (id: FableScene): number => (id === 'page' ? PAGE.end : FABLE_TIMES[id].end);
export function drawFable(id: FableScene, t: number, sheets: Sheets): void { S = sheets; if (t >= 0 && t < fableEnd(id)) SCENES[id].draw(t); }
export function fablePose(id: FableScene, t: number, out: Pose = { x: 0, y: 0, s: 1, sx: 1, rot: 0, a: 1 }): Pose {
  out.x = out.y = out.rot = 0; out.s = out.sx = out.a = 1;
  if (t > 0 && t < fableEnd(id)) SCENES[id].pose(t, out);
  return out;
}
