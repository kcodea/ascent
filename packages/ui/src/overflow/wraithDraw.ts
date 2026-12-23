/**
 * THE OPENING EVERY OVERFLOW SHARES (R-SQUATIMUS-WRAITHS-01, owner 2026-12-20, "Into Wraiths"): the minions that had no room leap up
 * together over the row, are seen for a blink, then come apart into motes and thin strands of teal magic, and the Overflow minion
 * pulls it in. They hang in the open table between the two rows, so the row is never moved and never covered.
 *
 * Nothing here knows who is paid or how: `into` is where the magic goes (an Overflow card's own payoff starts at `OVERFLOW.land`).
 * A pure function of `t` (ms at 1x from the leap). Units: a card's frame is 190 wide.
 */
import { carry, type Home, moved } from '../cardCarry';
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { clamp, eIO, eOut, FADE, glow, halo, LINE, lerp, PI, type Pt, put, sst, TAU, WIDE } from './strokes';
import { OVERFLOW } from './overflowTiming';

const MELT = OVERFLOW.melt, SZ = 0.7;
/** How far apart they hang. */
const SPREAD = 150;

/** One body with no room: where along the row it hangs, and how long after the first its magic lands. */
export interface Body { x: number; i: number; late: number }
export interface Opening {
  /** Where they come from (the dead minion's place, or the middle of the row), and the row's own line. */ from: number; y: number;
  /** Toward the middle of the table: -1 for the row at the bottom, 1 for the one at the top. */ inw: number;
  /** How far over the row they hang. */ hang: number;
  /** The Overflow minions that pull the magic in. */ into: readonly number[];
  bodies: Body[]; strands: Strand[][];
  /** Those minions' slots, and where each is from it right now: the magic ends on the minion. */ cards?: readonly Home[];
}
/** One thread of what a body was: where on it it starts and how it travels. */
interface Strand { a: number; r: number; ch: number; tw: number; am: number; f: number; to: number; /** Which of `into`. */ n: number }

/** Spread `n` bodies round `from`, inside the row's ends, the nearest to the Overflow minion first (its magic lands first). */
export function spreadBodies(n: number, from: number, left: number, right: number, into: number): number[] {
  const half = (SPREAD / 2) * (n - 1), lo = left - 30 + half, hi = right + 30 - half, mid = lo > hi ? (lo + hi) / 2 : clamp(from, lo, hi);
  return Array.from({ length: n }, (_, k) => mid - half + k * SPREAD).sort((a, b) => Math.abs(a - into) - Math.abs(b - into));
}

export function buildOpening(o: { bodies: number; from: number; left: number; right: number; y: number; inw: number; hang: number; into: readonly number[] }): Opening {
  const near = o.into[0] ?? o.from;
  const bodies = spreadBodies(o.bodies, o.from, o.left, o.right, near).map((x, i): Body => ({ x, i, late: Math.min(i, OVERFLOW.cap - 1) * OVERFLOW.step }));
  const strands = bodies.map((b) => Array.from({ length: 80 }, (_, k): Strand => {
    const sd = 300 + b.i * 17;
    return {
      a: R(k, sd) * TAU, r: Math.sqrt(R(k, sd + 1)), ch: o.hang + (R(k, sd + 2) - 0.5) * 70, tw: R(k, sd + 3) - 0.5,
      am: (10 + 16 * R(k, sd + 4)) * (R(k, sd + 5) < 0.5 ? -1 : 1), f: 2 + 2.2 * R(k, sd + 6), n: k % Math.max(1, o.into.length), to: o.into[k % Math.max(1, o.into.length)] ?? o.from,
    };
  }));
  return { from: o.from, y: o.y, inw: o.inw, hang: o.hang, into: o.into, bodies, strands };
}

const up = (b: number): number => eOut(b / OVERFLOW.leap);
const spot = { x: 0, y: 0, s: 1 };
/** Where a body is, `b` ms after the leap. */
function at(o: Opening, c: Body, b: number): typeof spot {
  const u = up(b);
  spot.x = lerp(o.from, c.x, u); spot.y = o.y + o.inw * o.hang * Math.sin((PI / 2) * u); spot.s = lerp(0.55, 1, u);
  return spot;
}

/** The body itself: its card in the air, coming apart. `s` is of a full card, `er` how far eaten, `lift` how high. */
export interface GhostPose { x: number; y: number; s: number; lift: number; al: number; er: number; flash: number }
export const GHOST_TINT = 2.8;
export function ghostPose(b: number, c: Body, o: Opening, out: GhostPose): boolean {
  out.al = 0;
  if (b < 0 || b > OVERFLOW.gone) return false;
  const u = up(b), q = b - MELT, m = eIO(clamp(q / 230));
  out.x = lerp(o.from, c.x, u);
  out.y = o.y + o.inw * (o.hang * Math.sin((PI / 2) * u) + 5 * Math.sin(Math.max(0, b - 150) * 0.008) + 10 * m);
  out.s = lerp(0.5, SZ, u) * (1 + 0.07 * m);
  out.lift = 0.75 * u;
  out.al = sst(0, 40, b) * (1 - sst(120, 245, q));
  out.er = q > 0 ? 0.95 * clamp(q / 235) ** 0.85 : 0;
  out.flash = 0.45 * (1 - u) + 0.6 * sst(0, 120, q);
  return out.al > 0.003;
}

/** A point `v` (0 to 1) along a strand of body `c`, `t` ms after the leap; it left the body at `a0`. */
const P = { x: 0, y: 0 };
const leave = new Float64Array(2);
function pullFrom(o: Opening, c: Body, k: Strand, a0: number): void {
  const p = at(o, c, a0);
  leave[0] = p.x + Math.cos(k.a) * k.r * 62 * p.s; leave[1] = p.y + Math.sin(k.a) * k.r * 78 * p.s;
}
function pull(o: Opening, c: Body, k: Strand, v: number, t: number): Pt {
  const dx = k.to - c.x, w = 1 - v, q = k.am * Math.sin(v * k.f + t * 0.006 + k.a) * Math.sin(PI * Math.min(1, v * 1.1 + 0.06));
  const g = w * w * w, h = 3 * w * w * v, m = 3 * w * v * v, n = v * v * v;
  P.x = g * leave[0]! + h * (c.x + Math.cos(k.a) * (k.r * 62 + 34) + dx * 0.22) + m * (k.to - dx * 0.1 + k.tw * 120) + n * (k.to + k.tw * 70) + q * 0.35;
  P.y = g * leave[1]! + h * (o.y + o.inw * k.ch) + m * (o.y + o.inw * (o.hang + 10 + k.tw * 50)) + n * (o.y + o.inw * 50) + q;
  const card = o.cards?.[k.n];
  if (card && moved(card.off)) { const p = carry(card, P.x, P.y), x = p.x - P.x, y = p.y - P.y; P.x += x * v * v; P.y += y * v * v; }
  return P;
}
/** Slow to leave, then drawn in faster and faster. */
const draw = (p: number): number => 0.22 * p + 0.78 * p ** 2.7;

/** Soft wisps that stream off a body as it leaps, lag behind it, then loosen and curl where it came apart. */
function shed(e: FireBuf, b: number, c: Body, o: Opening): void {
  if (b < 60 || b > 500) return;
  const m = o.bodies.length, al = sst(60, 120, b) * (1 - sst(260, 500, b)), sd = 800 + c.i * 19, n = m > 4 ? 4 : 6, loose = sst(90, 400, b), N = m > 2 ? 14 : 20;
  for (let k = 0; k < n; k++) {
    const lag = 110 + 80 * R(k, sd), off = (k - (n - 1) / 2) / (n / 2), sw = R(k, sd + 1) * TAU;
    for (let i = 0; i <= N; i++) {
      const u = i / N, p = at(o, c, Math.max(0, b - lag * (1 - u))), en = Math.sin(PI * (0.04 + 0.92 * u)) ** 0.8;
      const x = p.x + off * 50 * p.s * (0.5 + 0.5 * u) + Math.sin(sw + u * 2.4 + b * 0.007) * (5 + 24 * loose) + off * 30 * loose + (u - 0.5) * loose * 70 * (R(k, sd + 6) - 0.5);
      const y = p.y + (R(k, sd + 2) - 0.5) * 70 * p.s + Math.cos(sw * 1.7 + u * 1.9 - b * 0.006) * (4 + 18 * loose) - (u - 0.5) * loose * o.inw * 96;
      put(WIDE, i, x, y, (17 + 15 * R(k, sd + 3)) * en, u); put(LINE, i, x, y, 2.4 * en + 0.2, u);
      FADE[i * 2] = 1; FADE[i * 2 + 1] = en;
    }
    e.ribbon(K.WISP, WIDE, N + 1, 0.58, 0.72 * al, 0.4, R(k, sd + 4), 3.4, b * 0.0013, FADE);
    if (k % 2 === 0) e.ribbon(K.THREAD, LINE, N + 1, 0.85, 0.45 * al, 0.6, R(k, sd + 5), 0.35, 0);
  }
}

/** The body becoming magic: soft haze and fine strands unwinding off it, and motes, each with a short tail once it moves. */
function energy(e: FireBuf, b: number, c: Body, o: Opening): void {
  const land = OVERFLOW.land + c.late, sd = 500 + c.i * 13, S = o.strands[c.i]!, m = o.bodies.length, n = m > 2 ? 16 : 26;
  for (let k = 0; k < 10; k++) {
    const a = MELT + 5 + 150 * R(k, sd), z = land - 90 + 130 * R(k, sd + 1), p = (b - a) / (z - a);
    if (p <= 0 || p >= 1.35) continue;
    const hd = draw(Math.min(1, p)), tl = draw(clamp((p - 0.36) / 0.99)), al = sst(0, 0.18, p) * (1 - sst(1.05, 1.35, p));
    if (hd - tl < 0.004) continue;
    pullFrom(o, c, S[k]!, a);
    const thin = 1.6 + 2.6 * R(k, sd + 2), wide = 26 + 26 * R(k, sd + 3);
    for (let i = 0; i <= n; i++) {
      const u = i / n, q = pull(o, c, S[k]!, lerp(tl, hd, u), b), en = Math.sin(PI * (0.03 + 0.94 * u)) ** 0.8;
      put(LINE, i, q.x, q.y, thin * en + 0.3, u); put(WIDE, i, q.x, q.y, wide * en, u);
      FADE[i * 2] = 1; FADE[i * 2 + 1] = en * en;
    }
    e.ribbon(K.WISP, WIDE, n + 1, 0.62, 0.5 * al * lerp(1, 0.5, sst(0.45, 1, p)), 0.4, R(k, sd + 4), 5, b * 0.0012, FADE);
    if (k % 2) e.ribbon(K.THREAD, LINE, n + 1, 0.85, 0.5 * al, 0.6, R(k, sd + 5), 0.35, 0);
  }
  const T = m > 2 ? 4 : 6;
  for (let k = 0; k < 40; k++) {
    const a = MELT + 180 * R(k, sd + 6), z = land - 110 + 170 * R(k, sd + 7), p = (b - a) / (z - a);
    if (p <= 0 || p >= 1) continue;
    const s = S[k + 40]!, v = draw(p), al = sst(0, 0.1, p) * (1 - sst(0.94, 1, p)), tw = 0.75 + 0.25 * Math.sin(b * 0.03 + k * 2.1), sz = (3.6 + 5.2 * R(k, sd + 8) * R(k, sd + 9)) * (1 - 0.35 * v);
    pullFrom(o, c, s, a);
    if (p > 0.3) {
      for (let i = 0; i <= T; i++) { const q = pull(o, c, s, Math.max(0, v - (0.015 + 0.085 * p * p) * (1 - i / T)), b); put(LINE, i, q.x, q.y, sz * 0.42 * (i / T) + 0.2, i / T); }
      e.ribbon(K.THREAD, LINE, T + 1, 0.85, 0.42 * al, 0.4, R(k, sd + 10), 0.35, 0);
    }
    const q = pull(o, c, s, v, b);
    glow(e, q.x, q.y, sz * 2.6, 0.5, 0.34 * al * tw);
    glow(e, q.x, q.y, sz, 0.92, 0.95 * al * tw, 0.45);
  }
}

/** The whole opening, on the table under the cards. Its last magic is in at `OVERFLOW.land` plus one step. */
export function drawOpening(e: FireBuf, t: number, o: Opening): void {
  if (t < 0 || t > OVERFLOW.land + 420) return;
  const L = OVERFLOW.land;
  o.into.forEach((x, i) => { if (o.cards?.[i]) e.on(o.cards[i]!); halo(e, { x, y: o.y }, 1.4, 0.4, 0.55 * sst(L - 170, L, t) * (1 - sst(L + 40, L + 260, t))); });
  e.free();
  for (const c of o.bodies) {
    const p = at(o, c, t), x = p.x, y = p.y, q = t - MELT;
    if (t < 160) glow(e, x, y, 105, 0.4, 0.4 * eOut(t / 160) * (1 - sst(110, 160, t)));
    if (q >= 0 && q < 380) glow(e, x, y, 120, 0.4, 0.42 * sst(0, 100, q) * (1 - sst(120, 380, q)), 0.5);
  }
  for (const c of o.bodies) shed(e, t, c, o);
  if (t >= MELT) for (const c of o.bodies) energy(e, t, c, o);
}
