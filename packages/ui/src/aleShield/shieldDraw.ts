/**
 * DEFENSIVE ALE'S OWN CAST, the picture (R-FX-DEFENSIVE-ALE-01, "One Shield, Three Ways"). The shield painted on the mug rises out of
 * froth where the Ale was cast, becomes one shield for each minion it buffed, and each flies in BEHIND its card and locks there. A gleam
 * crosses it, then it draws inward and leaves as green mist that settles toward the card.
 *
 * A pure function of time. Units: the concept page's, a minion's frame `UNIT` wide. The board is never darkened and nothing is ever drawn
 * on an Attack or a Health (`over` leaves them out).
 */
import { carry, type Home, type Off } from '../cardCarry';
import { type FireBuf, type Fuel, K, R, RAMP_STEP } from '../felFire/fireMesh';
import { MOST_NUMBERS } from '../tribeBuff/tribeMesh';
import { back, eIn, eIO, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';
import { SHIELD } from './shieldTiming';

/** Ale green, and the white froth. Nothing over the cards is ever drawn on a number (`holes`). */
const GREEN = ['#033a30', '#0b8a72', '#2ad9a4', '#aeffe0', '#ffffff'] as const, FOAM = ['#b07a3c', '#ecd0a0', '#fff2d8', '#fffaf0', '#ffffff'] as const;
export const SHIELD_FUEL: Fuel = { ramp: GREEN, dark: 'vec3(.02, .05, .04)', smoky: true, ramps: [GREEN, FOAM], holes: MOST_NUMBERS };
export const UNIT = 180;
/** A minion's frame, from its middle, and how tall a shield is behind it. */
const RX = 90, RY = 108, TALL = 262, TAU = Math.PI * 2, STEPS = 54;

/** One crystal shield: its middle, how tall, and how it looks. `mist` 0 hard .. 1 only light in its own shape. */
export interface Crystal { x: number; y: number; h: number; rot: number; alpha: number; flash: number; mist: number }
export type PutCrystal = (over: boolean, c: Crystal) => void;

/** The way one shield flies, evenly spaced points. */
export interface Way { pts: Float32Array; len: number }
/** Out of `p`, over the open table, and in behind the card at `c` from the side `p` is on. */
export function wayTo(p: { x: number; y: number }, c: { x: number; y: number }): Way {
  const side = p.y > c.y ? 1 : -1, dx = c.x - p.x, y = c.y + side * RY * 0.86;
  const P = [[p.x, p.y], [p.x + dx * 0.34, p.y + (y - p.y) * 0.12 + side * 18], [p.x + dx * 0.74, lerp(p.y, y, 0.52)], [c.x - dx * 0.03, y], [c.x, c.y + side * 20]] as const;
  const raw: [number, number][] = [], l = [0], m = P.length - 1;
  for (let i = 0; i <= STEPS; i++) {
    const u = (i / STEPS) * m, k = Math.min(m - 1, Math.floor(u)), f = u - k, a = P[Math.max(0, k - 1)]!, b = P[k]!, q = P[k + 1]!, d = P[Math.min(m, k + 2)]!;
    const at = (j: 0 | 1): number => 0.5 * (2 * b[j] + (q[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * q[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * q[j] + d[j]) * f ** 3);
    raw.push([at(0), at(1)]);
    if (i > 0) l.push(l[i - 1]! + Math.hypot(raw[i]![0] - raw[i - 1]![0], raw[i]![1] - raw[i - 1]![1]));
  }
  const len = l[STEPS]!, pts = new Float32Array((STEPS + 1) * 2);
  for (let i = 0, j = 1; i <= STEPS; i++) {
    const s = (i / STEPS) * len;
    while (j < STEPS && l[j]! < s) j++;
    const f = (s - l[j - 1]!) / (l[j]! - l[j - 1]! || 1);
    pts[i * 2] = lerp(raw[j - 1]![0], raw[j]![0], f); pts[i * 2 + 1] = lerp(raw[j - 1]![1], raw[j]![1], f);
  }
  return { pts, len };
}
const AT = { x: 0, y: 0 };
function on(w: Way, u: number): { x: number; y: number } {
  const s = Math.min(1, Math.max(0, u)) * STEPS, i = Math.min(STEPS - 1, Math.floor(s)), f = s - i;
  AT.x = lerp(w.pts[i * 2]!, w.pts[i * 2 + 2]!, f); AT.y = lerp(w.pts[i * 2 + 1]!, w.pts[i * 2 + 3]!, f);
  return AT;
}

export interface Shielded { home: Home & { off: Off }; way: Way; /** 1, falling to 0 once its minion has left. */ seen: number }
/** `x`, `y`: where the Ale was cast. `behind`: from behind the card of the minion that cast it. */
export interface ShieldPic { x: number; y: number; behind?: boolean; cards: Shielded[] }

const LINE = new Float32Array(4 * 40);
/** A thin green trail that runs to the shield and is drawn in after it. */
function trail(e: FireBuf, t: number, c: Shielded, i: number): void {
  const { split: a, hit } = SHIELD, hd = eIO(seg(t, a, hit)), tl = eIn(seg(t, a + 60, hit + 170)), { dx, dy } = c.home.off, sd = 0.2 + i * 0.2;
  if (hd - tl < 0.02) return;
  const al = 0.6 * c.seen * (1 - sst(hit + 40, hit + 170, t)), n = 32;
  const cut = (wide: (v: number) => number): void => {
    for (let k = 0; k < n; k++) { const v = k / (n - 1), u = lerp(tl, hd, v), p = on(c.way, u); LINE[k * 4] = p.x + dx * u; LINE[k * 4 + 1] = p.y + dy * u; LINE[k * 4 + 2] = wide(v); LINE[k * 4 + 3] = v; }
  };
  cut((v) => 13.3 * Math.sin(Math.PI * (0.04 + 0.9 * v)));
  e.ribbon(K.WISP, LINE, n, 0.55, 0.8 * al, 0.2, sd, c.way.len * (hd - tl) * 0.012 + 0.5, t * 0.0015);
  cut((v) => 7 * (0.1 + 0.9 * v) * Math.sqrt(Math.max(0, 1 - v ** 12)));
  e.ribbon(K.THREAD, LINE, n, 0.72, al, 0.25, sd, 0.35, 0);
}
/** White froth and a little green spray, popping where the Ale was cast. */
function pop(e: FireBuf, t: number, x: number, y: number, less: number, wide: number): void {
  for (let k = 0; k < 16; k++) {
    const p = t / (430 * (0.5 + 0.6 * R(k, 9)));
    if (p >= 1) continue;
    const a = ((k + R(k, 10)) / 16) * TAU, d = wide * 74 * eOut(p) * (0.25 + 0.9 * R(k, 11)), r = (3 + 6.5 * R(k, 12)) * sst(0, 0.12, p) * (1 + 0.35 * sst(0.8, 1, p)), al = 1 - sst(0.78, 1, p), X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d;
    e.q(K.GLOW, X, Y, r * 1.9, r * 1.9, 0, 0.92, 0.75 * al, 0.25, RAMP_STEP); e.q(K.GLOW, X, Y, r, r, 0, 1, al, 0.15, RAMP_STEP);
  }
  for (let k = 0; k < 16 * less; k++) {
    const p = t / (430 * (0.55 + 0.6 * R(k, 5)));
    if (p >= 1) continue;
    const a = ((k + R(k, 6)) / 16) * TAU, d = wide * 150 * eOut(p) * (0.3 + 0.8 * R(k, 7)), z = (2 + 2.6 * R(k, 8)) * (1 - 0.5 * p), v = 1 - p;
    e.q(K.SPARK, x + Math.cos(a) * d, y + Math.sin(a) * d, z * 1.8 + 16 * v * v, z, a, 0.55 + 0.4 * R(k, 9), 1 - sst(0.55, 1, p), 0.35, k);
  }
}
/** The light a shield stands in. */
const lamp = (e: FireBuf, x: number, y: number, h: number, al: number): void => e.q(K.GLOW, x, y, h * 0.62, h * 0.62, 0, 0.42, 0.37 * al, 0.6);

/** A shield behind its card, `b` ms after it locked in. */
function locked(over: FireBuf, under: FireBuf, put: PutCrystal, b: number, c: Shielded, i: number, less: number): void {
  const { x, y } = c.home, { hit } = SHIELD, out = sst(SHIELD.draw + 50 - hit, SHIELD.gone - hit, b), h = TALL * (1 + 0.1 * Math.exp(-b * 0.016)) * lerp(1, 0.8, eIn(seg(b, SHIELD.draw - hit, SHIELD.gone - 20 - hit)));
  under.on(c.home);
  lamp(under, x, y + 2, h, (1 - out) * c.seen);
  const p = carry(c.home, x, y + 2);
  put(false, { x: p.x, y: p.y, h: h * c.home.off.s, rot: c.home.off.tilt, alpha: (1 - out) * c.seen, flash: 0.55 * Math.exp(-b * 0.016), mist: 0.5 * out });
  // The card's rim, alight for a moment.
  const rim = 0.8 * Math.exp(-b * 0.007) * c.seen;
  if (rim > 0.02) {
    for (let k = 0; k < 40; k++) { const v = k / 39, a = -Math.PI + v * TAU; LINE[k * 4] = x + Math.cos(a) * 84; LINE[k * 4 + 1] = y + Math.sin(a) * 106; LINE[k * 4 + 2] = 9; LINE[k * 4 + 3] = v; }
    under.ribbon(K.THREAD, LINE, 40, 0.85, rim, 0.25, 0.2, 0.35, 0);
  }
  // One soft gleam, slanting across the shield.
  const g = seg(b, SHIELD.gleam - hit, SHIELD.gleamed - hit);
  if (g > 0 && g < 1) {
    const X = x + lerp(-100, 100, g), al = 0.65 * Math.sin(Math.PI * g) * c.seen;
    under.q(K.GLOW, X, y, 30, 124, 0.22, 0.9, 0.6 * al, 0.5); under.q(K.GLOW, X, y, 13, 116, 0.22, 1, al, 0.3);
  }
  // Small drops settle inward, onto the card's rim.
  for (let k = 0; k < 24 * less; k++) {
    const p = (b - 250) / (320 * (0.7 + 0.5 * R(k, 20 + i * 7)));
    if (p <= 0 || p >= 1) continue;
    const a = ((k + 0.7 * R(k, 21 + i * 7)) / (24 * less)) * TAU, s = 1 - eIO(p), r = 1 + 0.34 * s * (0.75 + 0.4 * R(k, 22 + i * 7)) + 0.05 * Math.sin(a * 3 + p * 2) * s, z = (2 + 2.8 * R(k, 23)) * (1 - 0.45 * p), al = sst(0, 0.1, p) * (1 - sst(0.6, 1, p)) * c.seen;
    const X = x + Math.cos(a) * RX * r, Y = y + Math.sin(a) * RY * r;
    under.q(K.GLOW, X, Y, z * 3, z * 3, 0, 0.45, 0.45 * al, 0.8); under.q(K.GLOW, X, Y, z * 1.35, z * 1.35, 0, 0.9, al, 0.3);
  }
  // The card itself: white hot, then it cools through green.
  const hot = b < 50 ? 1 : Math.exp(-(b - 50) * 0.017);
  if (hot > 0.02) { over.on(c.home); over.q(K.GLOW, x, y, 104, 130, 0, lerp(1, 0.5, sst(35, 160, b)), 0.6 * hot * c.seen, 0.45); over.free(); }
  under.free();
}

/** The whole effect at `t`. `lite`: a phone, with half the loose light. */
export function drawShields(over: FireBuf, under: FireBuf, put: PutCrystal, t: number, pic: ShieldPic, lite = false): void {
  if (t < 0 || t >= SHIELD.end) return;
  const { x, y, cards } = pic, less = lite ? 0.5 : 1, solo = cards.length === 1, back0 = pic.behind === true, tall = back0 ? 250 : 140, top = back0 ? under : over, { split, parted, hit } = SHIELD;
  pop(top, t, x, y, less, back0 ? 1.7 : 1);
  // One shield out of the froth. For one minion it is the very shield that flies.
  const h0 = tall * Math.max(0, back(seg(t, SHIELD.rise, SHIELD.risen), 1.7)), left = solo ? (t < split ? 1 : 0) : 1 - sst(split, parted, t);
  if (h0 > 0 && left > 0) { lamp(top, x, y, h0, left); put(!back0, { x, y, h: h0, rot: 0, alpha: left, flash: 0.6 * sst(SHIELD.risen, 170, t), mist: 0 }); }
  cards.forEach((c, i) => {
    if (c.seen <= 0) return;
    if (t > split) trail(under, t, c, i);
    if (t >= hit) { locked(over, under, put, t - hit, c, i, less); return; }
    if (t <= split) return;
    const u = eIO(seg(t, split, hit)), { off } = c.home, p = on(c.way, u), X = lerp(p.x, c.home.x, sst(0.8, 1, u)) + off.dx * u, Y = lerp(p.y, c.home.y, sst(0.75, 1, u)) + off.dy * u;
    const h = lerp(solo ? tall : 90, TALL * lerp(1, off.s, u), eIn(u)), al = (solo ? 1 : sst(split, 200, t)) * c.seen;
    lamp(under, X, Y, h, al); put(false, { x: X, y: Y, h, rot: off.tilt * u, alpha: al, flash: solo ? 0.6 * (1 - sst(split, 230, t)) : 0, mist: 0 });
  });
}

/** The card's own small jump as its shield locks in, `b` ms after. */
export const lockScale = (b: number): number => (b < 0 ? 1 : 1 + 0.07 * Math.exp(-b * 0.0115) * Math.cos(b * 0.021));
