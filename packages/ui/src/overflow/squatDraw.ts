/**
 * SQUATIMUS PAYS IT OUT (R-SQUATIMUS-WRAITHS-01, owner 2026-12-20, "with the waves"): he rears up and slams, a wave of light rolls out
 * from him along the row each way and stops at the last minion, and as it passes under a minion its aura pulses out.
 *
 * TWO ripples a minion for one Echo, never more: one from each of two slams, or both from the only one (`slamsFor`).
 * A pure function of `t` (ms at 1x from the leap). It all lies on the table, under the cards. Units: a card's frame is 190 wide.
 */
import type { Home } from '../cardCarry';
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { eIn, eOut, glow, halo, LINE, lerp, motes, PI, pulse, put, rimSparks, RX, RY, seg, sst, TAU, WIDE, wisps } from './strokes';
import { OVERFLOW, type Slam, waveAt } from './overflowTiming';

const V = OVERFLOW.wave;
export interface Payoff { /** The minions of the row, left to right. */ row: readonly number[]; /** The last of `row` is no minion but a rune's place past one end of it (R-RUNE-OVERFLOW-FX-01): waves start there and roll along the whole row. */ badge?: boolean; y: number; /** Which of them are the Squatimuses, in the order they pay. */ givers: readonly number[]; slams: readonly Slam[]; /** How many rings slam `s` gives minion `j` (its crests, unless other Overflow cards share the row: `payoff.ts`). */ rings?: (s: number, j: number) => number; /** Where each of the row really is: its light goes with it. The waves stay on the board. */ cards?: readonly Home[] }

const standing = (p: Payoff): number => p.row.length - (p.badge ? 1 : 0);
export const payoffEnd = (p: Payoff): number => {
  const l = p.row[0] ?? 0, r = p.row[standing(p) - 1] ?? 0;
  return p.slams.reduce((m, s) => { const x = p.row[p.givers[s.giver] ?? 0] ?? 0; return Math.max(m, s.at + OVERFLOW.tail, waveAt(s, Math.max(x - l, r - x)) + 700); }, 0);
};

/** His own card: up toward the camera, down with a crack, and a squash as he lands. `t` against his own slams. */
export interface Rear { sx: number; sy: number; lift: number }
const punch = (b: number, a: number): number => (b < 0 ? 1 : 1 - a * Math.exp(-b * 0.0115) * Math.cos(b * 0.021));
/** `slams`: his own, or a picking card's payouts (`up` 0.15 and no squash: it only rises a little). `land`: when its magic is all in. */
export function rearPose(t: number, slams: readonly number[], up = 0.26, land: number = OVERFLOW.land): Rear {
  const v = slams[0] ?? OVERFLOW.slam, u = eOut(seg(t, v - 150, v - 40)) * (1 - eIn(seg(t, v - 40, v)));
  let sx = 1 + up * u, sy = sx;
  const p = t >= land && t < land + 500 ? punch(t - land, 0.07) : 1; // the magic arriving
  sx *= p; sy *= p;
  if (up > 0.2) for (const s of slams) if (t >= s && t < s + 400) { const d = Math.exp(-(t - s) * 0.014); sx *= 1 + 0.1 * d; sy *= 1 - 0.09 * d; }
  return { sx, sy, lift: u };
}
/** He starts up this long before his first slam. */
export const REAR_LEAD = 150;

/** A minion the wave has just reached (`b` ms ago): a small punch, and its card hot for a moment. */
export const STRUCK_MS = 500;
export const struckScale = (b: number): number => punch(b, 0.07);
export const struckFlash = (b: number): number => (b < 0 ? 0 : 0.285 * (b < 50 ? 1 : Math.exp(-(b - 50) * 0.017)));
export const struckTint = (b: number): number => lerp(4, 1.3, sst(35, 120, b));

/** One crest of light rolling along the table from him to the end of the row: nothing where he is the end. */
function wave(e: FireBuf, b: number, x: number, end: number, y: number, i: number, al: number, crests: number): void {
  const d = Math.sign(end - x);
  if (d === 0 || b < 0) return;
  const x0 = x + d * 70, L = Math.abs(end + d * 96 - x0), far = b * V, u = Math.min(1, far / L), X = x0 + d * L * u, late = Math.max(0, b - L / V);
  const A = al * sst(0, 55, b) * (1 - sst(0, 210, late)) * (1 - 0.25 * u);
  if (A <= 0.01) return;
  const H = lerp(104, 146, eOut(far / 260)) * (1 + 0.1 * sst(0, 200, late));
  for (let q = 0; q < crests; q++) {
    const back = q * 84 * Math.min(1, far / 160), w = [46, 58][q]! * (1 + 0.5 * sst(0, 200, late));
    for (let j = 0; j <= 24; j++) {
      const v = (j / 24) * 2 - 1, bow = 62 * (1 - v * v) - 34, px = X - d * back + d * bow + 5 * Math.sin(v * 5 + b * 0.018 + q * 2 + i), py = y + v * H * (1 - 0.07 * q) + 4 * Math.sin(v * 8 - b * 0.014 + q), pw = w * Math.max(0, 1 - v * v) ** 0.55;
      put(WIDE, j, px, py, pw, j / 24); put(LINE, j, px + d * 7, py, pw * 0.3, j / 24);
    }
    e.ribbon(K.WISP, WIDE, 25, [0.74, 0.58][q]!, [1, 0.85][q]! * A, 0.42, 0.17 * i + 0.31 * q + (d > 0 ? 0.5 : 0), 2.2, b * 0.0016);
    if (!q) e.ribbon(K.THREAD, LINE, 25, 1, A, 0.25, 0.2 * i, 0.35, 0);
  }
  const len0 = Math.min(far, 150);
  if (len0 >= 20) for (let k = 0; k < 7; k++) { // long wisps it drags along the table
    const v = ((k + 0.5) / 7) * 2 - 1, len = Math.min(far, 150 + 90 * R(k, i + 3));
    for (let j = 0; j <= 12; j++) { const m = j / 12; put(LINE, j, X + d * (22 * (1 - v * v) - 6) - d * len * (1 - m), y + v * H * 0.86 + 7 * Math.sin(m * 5 + k * 2 + b * 0.012), 11 * Math.sin(PI * (0.04 + 0.92 * m)), m); }
    e.ribbon(K.WISP, LINE, 13, 0.55, 0.7 * A, 0.3, R(k, i + 5), 2.4, b * 0.0012);
  }
  glow(e, X - d * 30, y, 130, 0.55, 0.55 * A, 0.6, H * 1.15);
  for (let k = 0; k < 16; k++) { // dust and sparks kicked forward
    const a = ((k + 0.4 * R(k, i + 7)) / 16) * L * 0.98, p = (b - a / V) / (300 + 200 * R(k, i + 8));
    if (p <= 0 || p >= 1) continue;
    const v = R(k, i + 9) * 2 - 1, gx = x0 + d * (a + 46 * eOut(p)), gy = y + v * H * 0.98, s = (3 + 4 * R(k, i + 11)) * (1 - 0.5 * p);
    glow(e, gx, gy, s * 2.8, 0.5, 0.4 * al * (1 - p));
    glow(e, gx, gy, s, 0.95, 0.9 * al * (1 - p), 0.45);
  }
  if (late > 0 && late < 420) for (let k = 0; k < 7; k++) { // a last breath where the row ends
    const v = ((k + 0.5) / 7) * 2 - 1, p = late / 420, len = 58 * eOut(p);
    for (let j = 0; j <= 10; j++) { const m = j / 10; put(LINE, j, X + d * (10 + len * m), y + v * H * 0.8 + Math.sin(m * 3 + k) * 9 * m + v * 18 * m * p, 12 * Math.sin(PI * (0.04 + 0.9 * m)) * (1 - 0.4 * p), m); }
    e.ribbon(K.WISP, LINE, 11, 0.5, 0.6 * al * (1 - p), 0.2, R(k, i + 13), 1.5, b * 0.001);
  }
}

/** The light a minion gives as the wave passes under it. `rings`: its ripples from this slam (his own slam has given him his). */
function aura(e: FireBuf, b: number, x: number, y: number, seed: number, strong: number, rings: number): void {
  if (b < 0 || b > 700) return;
  const T = { x, y }, al = 0.6 * strong;
  halo(e, T, 1.75, 0.42, 0.75 * al * Math.exp(-b * 0.009));
  if (rings) pulse(e, b, T, 1.45, 340, al);
  if (rings > 1) pulse(e, b - 70, T, 1.45 * 0.84, 320, 0.5 * al, 0.035);
  rimSparks(e, b, T, Math.round(8 * strong), 40 + seed, 0.95, 1);
  wisps(e, b, T, strong < 1 ? 1 : 3, 60 + seed, 0.8, al);
  motes(e, b - 30, T, strong < 1 ? 1 : 4, 80 + seed);
}

/** The magic is all in, `b` ms ago. */
export function drawArrival(e: FireBuf, b: number, x: number, y: number): void {
  if (b < 0 || b >= 420) return;
  halo(e, { x, y }, 1.5, 0.45, 0.6 * Math.exp(-b * 0.009));
  pulse(e, b, { x, y }, 1.35, 260, 0.5, 0.03);
}

export function drawPayoff(e: FireBuf, t: number, p: Payoff): void {
  if (p.slams.length === 0 || t < OVERFLOW.land) return;
  const left = p.row[0]!, right = p.row[standing(p) - 1]!;
  p.slams.forEach((s, i) => {
    const b = t - s.at, me = p.givers[s.giver]!, x = p.row[me]!, T = { x, y: p.y };
    if (b < 0 || b > OVERFLOW.tail) return;
    if (p.cards) e.on(p.cards[me]!);
    halo(e, T, 1.5, 0.6, 0.8 * s.power * Math.exp(-b * 0.012));
    pulse(e, b, T, 1.9, 330, 0.8);
    if (s.crests > 1) pulse(e, b - 70, T, 1.6, 320, 0.45, 0.035);
    for (let z = 0; z < 7; z++) { // pale dust off the table
      const q = b / (520 * (0.6 + 0.5 * R(z, i + 3)));
      if (q >= 1) continue;
      const a = (((z + 0.5 * R(z, i + 4)) / 7) * 2 - 1) * PI, r = 0.95 + eOut(q) * (0.5 + 0.6 * R(z, i + 5)), size = 44 * (0.5 + 0.8 * eOut(q));
      e.q(K.PUFF, x + Math.cos(a) * RX * r, p.y + Math.sin(a) * RY * r, size, size, (R(z, i + 6) * TAU), 0.42 * (1 - q), 0.16 * (1 - q), 0.2, z + i, q * 0.8, 1, -q * 0.1);
    }
    e.free();
    if (x >= left) wave(e, b, x, left, p.y, i, s.power, s.crests);
    if (x <= right) wave(e, b, x, right, p.y, i, s.power, s.crests);
  });
  p.slams.forEach((s, i) => {
    const me = p.givers[s.giver]!; // his own slam has already given him his ripples
    p.row.forEach((x, j) => { if (j >= standing(p)) return; if (p.cards) e.on(p.cards[j]!); aura(e, t - waveAt(s, x - p.row[me]!), x, p.y, i * 3 + j, s.aura, j === me ? 0 : p.rings ? p.rings(i, j) : s.crests); });
  });
  e.free();
}
