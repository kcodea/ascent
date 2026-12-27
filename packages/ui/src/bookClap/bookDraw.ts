/**
 * FRONT TO BACK'S OWN CAST, the picture (R-FX-FRONT-TO-BACK-01, "Clap Shut"). A book of golden light opens on top of the minion and claps
 * shut on it. Three strengths: a thin book, a thick one that throws loose pages, a great one that runs through all its pages first.
 *
 * A pure function of time. Units: the concept page's, a minion `UNIT` wide, with the card's middle at 0, 0. The card's own move is `off`.
 */
import { atHome, carry, type Home, type Off } from '../cardCarry';
import { type FireBuf, type Fuel, K, R } from '../felFire/fireMesh';
import { back, clamp, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';
import { PAGE, type PageBuf } from './pageMesh';
import { BOOK, type Strength } from './bookTiming';

export const BOOK_FUEL: Fuel = { ramp: ['#5e2703', '#c4700a', '#ffba28', '#ffeb9c', '#ffffff'], dark: 'vec3(.05, .025, .03)' };
export const UNIT = 134;
const TAU = Math.PI * 2, LEAF_N = 12, SHEET_N = 10, HW = 108, HH = 146;
/** How long the light stays after the last clap. */
export const BOOK_TAIL = 1000;

export interface BookPic {
  s: Strength;
  /** When it claps, in order, and how strong each one is. */
  claps: number[]; power: Strength[];
  home: Home & { off: Off };
}
export const bookPic = (s: Strength): BookPic => ({ s, claps: [], power: [], home: { x: 0, y: 0, off: atHome() } });
export const bookEnd = (b: BookPic): number => b.claps[b.claps.length - 1]! + BOOK_TAIL;

const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const bell = (t: number, a: number, b: number, c: number): number => (t < b ? sst(a, b, t) : 1 - sst(b, c, t));

/** The card's own size, `b` ms after a clap. */
export const clapScale = (b: number, s: Strength): number => (b < 0 ? 1 : 1 + [0.13, 0.17, 0.23][s]! * Math.exp(-b * 0.011) * Math.cos(b * 0.019));
export const CLAP_KICK_MS = 460;
/** The table's shake, `b` ms after a clap. Picture units. */
export function clapShake(b: number, s: Strength): { x: number; y: number } {
  if (b < 0 || b >= 320) return { x: 0, y: 0 };
  const k = [2.7, 4, 6.5][s]! * Math.exp(-b * 0.013) * (1 - sst(240, 320, b));
  return { x: Math.sin(b * 0.16) * k * 0.6, y: Math.cos(b * 0.13) * k };
}

// ── pages ──
const A = { x: 0, y: 0 }, B = { x: 0, y: 0 };
/** One leaf, turning about the spine. `th`: 0 = flat to the right, PI = flat to the left. The far edge lags by `curl`. */
function leaf(o: PageBuf, home: Home, written: boolean, w: number, h: number, th: number, curl: number, light: number, al: number): void {
  if (al <= 0.01) return;
  let X = 0, Z = 0, x0 = 0, t0 = -h / 2, b0 = h / 2;
  // Which face shows is one answer for the whole leaf: where its far edge is.
  let far = 0;
  for (let i = 0; i < LEAF_N; i++) { const u = (i + 0.5) / LEAF_N; far += Math.cos(th + curl * u * u); }
  const right = far >= 0, page = written ? (right ? PAGE.writtenR : PAGE.writtenL) : right ? PAGE.plainR : PAGE.plainL;
  for (let i = 0; i < LEAF_N; i++) {
    const u = (i + 0.5) / LEAF_N, g = th + curl * u * u;
    X += (Math.cos(g) * w) / LEAF_N; Z += (Math.sin(g) * w) / LEAF_N;
    const k = 1 / (1 - Math.max(0, Z) / 560), x1 = X * k, t1 = (-h / 2) * k - Z * 0.1, b1 = (h / 2) * k - Z * 0.1, v0 = i / LEAF_N, v1 = (i + 1) / LEAF_N;
    quad(o, home, page, x0, t0, x0, b0, x1, t1, x1, b1, right ? v0 : 1 - v0, right ? v1 : 1 - v1, light, al, al);
    x0 = x1; t0 = t1; b0 = b1;
  }
}
function quad(o: PageBuf, home: Home, page: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, u0: number, u1: number, light: number, a0: number, a1: number): void {
  let p = carry(home, ax, ay); A.x = p.x; A.y = p.y;
  p = carry(home, bx, by); B.x = p.x; B.y = p.y;
  p = carry(home, cx, cy); const Cx = p.x, Cy = p.y;
  p = carry(home, dx, dy);
  o.put(A.x, A.y, B.x, B.y, Cx, Cy, p.x, p.y, page, u0, u1, light, a0, a1);
}
const SX = new Float32Array(SHEET_N + 1), SZ = new Float32Array(SHEET_N + 1);
/** One loose page in the air, bent about its own middle and turned by `rot`. */
function sheet(o: PageBuf, home: Home, x: number, y: number, w: number, h: number, turn: number, curl: number, rot: number, light: number, al: number): void {
  if (al <= 0.01) return;
  SX[0] = SZ[0] = 0;
  for (let i = 0; i < SHEET_N; i++) { const s = ((i + 0.5) / SHEET_N) * 2 - 1, g = turn + curl * s * Math.abs(s); SX[i + 1] = SX[i]! + (Math.cos(g) * w) / SHEET_N; SZ[i + 1] = SZ[i]! + (Math.sin(g) * w) / SHEET_N; }
  const mx = SX[SHEET_N / 2]!, mz = SZ[SHEET_N / 2]!, C = Math.cos(rot), S = Math.sin(rot);
  for (let i = 0; i < SHEET_N; i++) {
    const k0 = 1 / (1 - (SZ[i]! - mz) / 620), k1 = 1 / (1 - (SZ[i + 1]! - mz) / 620), a = (SX[i]! - mx) * k0, b = (SX[i + 1]! - mx) * k1, p = (h / 2) * k0, q = (h / 2) * k1;
    quad(o, home, PAGE.writtenR, x + a * C + p * S, y + a * S - p * C, x + a * C - p * S, y + a * S + p * C, x + b * C + q * S, y + b * S - q * C, x + b * C - q * S, y + b * S + q * C, i / SHEET_N, (i + 1) / SHEET_N, light, al, al);
  }
}
/** Loose pages thrown out by the clap. They go up over open table, never across a neighbour's face. */
function loose(o: PageBuf, home: Home, b: number, n: number, far: number): void {
  const half = Math.ceil(n / 2);
  for (let k = 0; k < n; k++) {
    const q = (b - 14 * (k % 3)) / (470 + 230 * R(k, 61));
    if (q <= 0 || q >= 1) continue;
    const s = k % 2 ? 1 : -1, v = -1.52 + (0.8 * ((k >> 1) + 0.5 + 0.5 * (R(k, 62) - 0.5))) / half, g = s < 0 ? Math.PI - v : v, d = 66 + eOut(q) * far * (0.75 + 0.35 * R(k, 63)), z = (1 + 0.2 * R(k, 64)) * (1 - 0.2 * q);
    sheet(o, home, Math.cos(g) * d, Math.sin(g) * d * 0.95 - 12 * eOut(q), 50 * z, 66 * z, 0.75 * Math.sin(q * 5.2 + k * 1.3), 0.38 * Math.sin(q * 6 + k), s * (0.25 + 0.55 * R(k, 66) + 0.7 * q), 0.12 * (1 - q), sst(0, 0.05, q) * sst(1, 0.42, q));
  }
}

/** The whole effect at `t`. `lite`: a phone, with half the sparks. */
export function drawBook(o: PageBuf, over: FireBuf, under: FireBuf, t: number, pic: BookPic, lite = false): void {
  const { s, claps, home } = pic, Q = BOOK[s], n = Q.pages, W = HW * Q.size, H = HH * Q.size, last = claps.length - 1;
  let i = 0;
  while (i < last && t >= claps[i]!) i++;
  const a = claps[i]!, end = claps[last]!, first = i === 0, p = first ? 0 : t - claps[i - 1]!, less = lite ? 0.5 : 1;
  over.on(home); under.on(home);
  // It opens once. Cast again, it springs back open off the clap before.
  const u = back(seg(t, 10, 150 + s * 15), 1.2 + 0.25 * s), open = (1 - u) * 1.45, reopened = first ? 1 : eOut(seg(p, 15, 140));
  const closing = (from: number, to: number, pow: number): number => Math.max(1 - reopened, seg(t, from, to) ** pow);
  const run = Q.turns && first ? bell(t, 130, 220, a - 120) : 0, light = 0.34 * sst(a - 70, a, t) * (1 - 0.5 * sst(a, a + 120, t));
  const left = 1 - sst(end + 45, end + 165 + s * 25, t), al = clamp(u) * left, shut = closing(first ? a - 175 : a - 145, a, 1.8 + 0.35 * s);
  if (t > 10 && left > 0) {
    const curl = -0.4 * bell(t, first ? a - 190 : a - 150, a - 75, a), fan = first ? sst(a - 240, a - 160, t) : 1;
    for (const side of [-1, 1]) {
      const go = (q: number): number => (side < 0 ? Math.PI - q : q);
      leaf(o, home, false, W, H, go(Math.max(open, shut * 1.34)), 0, light, al * 0.7);
      for (let j = 0; j < n; j++) {
        const f = (j + 1) / n, top = j === n - 1, sh = closing((first ? a - 160 : a - 130) - 45 * f, a - 6 * f, 2);
        const th = Math.max(open * (1 - 0.2 * f), 0.04 + 0.42 * f * fan * (1 - sh) + sh * (1.36 - 0.1 * (1 - f)));
        leaf(o, home, top, W * (1 - 0.05 * f), H * (1 - 0.04 * f), go(th), curl * side, light, al * (top ? 1 - 0.45 * run : Math.max(0.34, 0.62 - 0.03 * n - (n > 4 ? 0.06 : 0))));
      }
    }
    // The great book runs through its pages, front to back, faster and faster.
    for (let j = 0; j < Q.turns; j++) {
      const f = j / (Q.turns - 1), s0 = 125 + 300 * f ** 0.72, q = seg(t, s0, s0 + 185 - 50 * f);
      if (q > 0 && q < 1) leaf(o, home, true, W * 0.95, H * 0.97, Math.PI * eIO(q), 1.1 * Math.sin(q * Math.PI), 0.12 + 0.42 * Math.sin(q * Math.PI), sst(0, 0.12, q) * sst(1, 0.82, q));
    }
  }
  // Motes lift off the pages as they swing.
  for (let k = 0; k < (10 + 5 * n) * less; k++) {
    const q = (t - (60 + (BOOK[s].hit - 140) * R(k, 3))) / (260 + 240 * R(k, 4));
    if (q <= 0 || q >= 1) continue;
    const side = R(k, 2) < 0.5 ? -1 : 1, x = side * W * (0.35 + 0.6 * R(k, 5)) * Math.cos(clamp(shut) * 1.5), z = 5.5 * (1 - q * 0.5);
    over.q(K.GLOW, x, (R(k, 6) - 0.5) * H * 0.9 - 34 * eOut(q), z, z, 0, 0.8, sst(0, 0.2, q) * sst(1, 0.5, q), 0.4);
  }
  // The spine: one tall line, brightest as it shuts.
  const spine = 0.8 * clamp(u) * (1 - sst(a - 40, a, t));
  if (spine > 0 && t > 10 && i <= last && t < end) { over.q(K.GLOW, 0, -3, 4.5, 80 * Q.size, 0, 1, spine, 0.3); over.q(K.GLOW, 0, -3, 15, 84 * Q.size, 0, 0.55, 0.5 * spine, 0.35); }
  claps.forEach((at, k) => {
    const b = t - at, S = pic.power[k] ?? s, z = BOOK[S].size, q = b < 0 ? seg(t, at - 60, at) ** 2 : 1 - seg(b, 40, (k < last ? 160 : 260) + 30 * S);
    if (q > 0) { over.q(K.GLOW, 0, -4, 13 + 12 * q + 4 * S, 88 * z, 0, 1, 0.95 * q, 0.3); over.q(K.GLOW, 0, -4, 46 + 34 * eOut(Math.max(0, b) / 200), 98 * z, 0, 0.6, 0.5 * q, 0.4); }
    if (b < 0 || b > BOOK_TAIL) return;
    // The card itself flares, then light behind it and sparks round it. No line round the edge, no floor ring.
    over.q(K.GLOW, 0, 0, 78, 96, 0, 0.95, 0.42 * Math.exp(-b * 0.016), 0.6);
    const lamp = Math.exp(-b * [0.0055, 0.0047, 0.0038][S]!) * sst(760 + 130 * S, 420, b), L = [1.14, 1.34, 1.62][S]!;
    under.q(K.GLOW, 0, 0, 160 * L, 168 * L, 0, 0.5, lamp, 0.4); under.q(K.STAR, 0, 0, 150 * L, 158 * L, 0.4, 0.9, 0.8 * lamp, 0.3, 6);
    for (let m = 0; m < [24, 34, 48][S]! * less; m++) {
      const f = (b - 30 * R(m, 11)) / (260 + 260 * R(m, 7));
      if (f <= 0 || f >= 1) continue;
      const g = R(m, 3 + k) * TAU, d = eOut(f) * (14 + 58 * R(m, 8));
      over.q(K.SPARK, Math.cos(g) * (60 + d), Math.sin(g) * (72 + d), (6 + 7 * R(m, 9)) * (1 - f * 0.6), 2.6, g, 1, sst(1, 0.55, f), 0.35, m);
    }
    if (BOOK[S].loose) loose(o, home, b, BOOK[S].loose, BOOK[S].far);
  });
  over.free(); under.free();
}

/** The light on a copy you hold as its number goes up, `b` ms in. `x`, `y`: the number. */
export function drawHeld(over: FireBuf, b: number, x: number, y: number, w: number): void {
  if (b < 0 || b > 760) return;
  const f = Math.exp(-b * 0.0055) * sst(760, 420, b), z = 40 + 22 * eOut(b / 220);
  over.q(K.GLOW, x, y, w, 24, 0, 0.6, 0.75 * f, 0.4);
  over.q(K.STAR, x, y, z, z, 0.4, 1, 0.7 * Math.exp(-b * 0.014), 0.3, 7);
  for (let k = 0; k < 8; k++) {
    const q = b / (520 * (0.5 + 0.5 * R(k, 51)));
    if (q <= 0 || q >= 1) continue;
    const g = R(k, 53) * TAU, r = 46 * eOut(q) * (0.25 + 0.9 * R(k, 55)), s = lerp(1.6, 4, R(k, 56)) * (1 - q * 0.5);
    over.q(K.GLOW, x + Math.cos(g) * r, y + Math.sin(g) * r, s * 1.4, s * 1.4, 0, 1, sst(1, 0.5, q), 0.3, k);
  }
}
export const heldScale = (b: number): number => 1 + 0.045 * Math.exp(-b * 0.01) * Math.cos(b * 0.018);
