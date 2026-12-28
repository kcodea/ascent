/**
 * LANTERN OF SOULS' OWN CAST, the picture (R-FX-LANTERN-SOULS-01, "Set Them Free"). The spell folds into one teal flame, the flame bursts,
 * and one soul leaves it for every Undead: it goes once round the card's edge and into the Attack, and that card's edge lights up.
 *
 * A pure function of time and place. Units: the concept page's, a minion `UNIT` wide. 0 ms = you let go of the spell; a cast by a minion or
 * a rune opens at `LANTERN.caster`, with the flame already lit above it. THE TABLE RULE: everything lies flat round the card's own rim.
 */
import { type FireBuf, type Fuel, K, R, type StripPoint } from '../felFire/fireMesh';
import { back, clamp, eIn, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';

/** The Undead teal (`--t-undead` #22b8a8), deeper in the shade and paler at the heart. */
export const LANTERN_FUEL: Fuel = { ramp: ['#03231f', '#0d7f71', '#22b8a8', '#3fe0c8', '#c9fff2'], dark: 'vec3(.01, .04, .04)' };
/** In ms at 1x. `leave`: the first soul goes, one more every `step` (`late` after the first eight); `near`/`far`: how long it flies to your
 *  board or to the Shop; `turn`: once round the card. */
export const LANTERN = { caster: 150, leave: 225, step: 22, late: 9, near: 190, far: 250, turn: 215, tail: 700, alone: 1000 } as const;
export const UNIT = 134;
/** Where the Attack number sits, from the card's middle, and its angle on the edge. */
export const COIN = { x: -46, y: 56 } as const;
const G0 = 2.29, RX = 82, RY = 94, CUT = 0.5, TAU = Math.PI * 2;

export interface Pt { x: number; y: number }
/** A card in the picture: where it is this frame, how big (1 = at rest) and how far it leans. */
export interface Seat extends Pt { s: number; tilt: number }
export interface Soul extends Seat {
  /** Its place in the order they leave. */
  k: number; leave: number; land: number; far: boolean; taunt: boolean;
  /** Where it left from: with its giver until then. */
  x0: number; y0: number;
}
export const leaveAt = (k: number): number => LANTERN.leave + Math.min(k, 7) * LANTERN.step + Math.max(0, k - 7) * LANTERN.late;
/** When the soul for the `k`th Undead reaches its Attack. */
export const landAt = (k: number, far: boolean): number => leaveAt(k) + (far ? LANTERN.far : LANTERN.near) + LANTERN.turn;

const bell = (t: number, a: number, b: number, c: number): number => (t < b ? sst(a, b, t) : 1 - sst(b, c, t));
/** The spell card you let go of, folding into the flame. Null = gone. */
export function foldPose(t: number, at: Pt): { x: number; y: number; s: number; al: number; hot: number } | null {
  const f = eIn(seg(t, 0, 150));
  return f >= 1 ? null : { x: at.x, y: at.y, s: 1 - 0.83 * f, al: 1 - sst(0.8, 1, f), hot: 0.85 * sst(0.1, 0.8, f) };
}
/** The Undead's own size and lift once its soul is in, `b` ms after. */
export const litScale = (b: number): number => (b < 0 ? 1 : 1 - 0.055 * Math.exp(-b * 0.008) * Math.cos(b * 0.022));
export const litLift = (b: number): number => (b < 20 ? 0 : -5 * Math.abs(Math.sin((b - 20) * 0.022)) * Math.exp(-(b - 20) * 0.007));

const N = 26;
const wide: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const core: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const P: Pt = { x: 0, y: 0 };

/** A point of the card's own, wherever the card is now. */
function on(c: Seat, x: number, y: number): void {
  const C = Math.cos(c.tilt) * c.s, S = Math.sin(c.tilt) * c.s;
  P.x = c.x + C * x - S * y; P.y = c.y + S * x + C * y;
}
/** Out of the flame, once round the card, into the Attack. */
function way(c: Soul, v: number): void {
  if (v < CUT) {
    const w = v / CUT, m = 1 - w, side = Math.sign(c.x - c.x0) || -1;
    on(c, Math.cos(G0) * RX, Math.sin(G0) * RY); const ex = P.x, ey = P.y;
    on(c, Math.cos(G0) * RX + 1.1 * Math.sin(G0) * RX, Math.sin(G0) * RY - 1.1 * Math.cos(G0) * RY); const bx = P.x, by = P.y;
    const spread = Math.min(c.k, 7), ax = c.x0 + side * (90 + spread * 16), ay = c.y0 - 10 - spread * 9, z = Math.sin(w * Math.PI) * Math.sin(w * 9 + c.k * 1.7) * 11;
    const A = m * m * m, B = 3 * m * m * w, D = 3 * m * w * w, F = w * w * w;
    P.x = A * c.x0 + B * ax + D * bx + F * ex + z * 0.5; P.y = A * c.y0 + B * ay + D * by + F * ey + z;
    return;
  }
  const w = (v - CUT) / (1 - CUT), g = G0 + TAU * w, m = sst(0.86, 1, w);
  on(c, lerp(Math.cos(g) * RX, COIN.x, m), lerp(Math.sin(g) * RY, COIN.y, m));
}

function drawSoul(o: FireBuf, c: Soul, v: number, z: number, sd: number, t: number, n: number): void {
  const tail = Math.max(0, v - 0.26), k = 1 + 0.1 * Math.sin(t * 0.031 + sd);
  if (v - tail > 0.004) {
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = wide[i]!, b = core[i]!;
      way(c, lerp(tail, v, u));
      a[0] = b[0] = P.x; a[1] = b[1] = P.y;
      a[2] = 21 * z * (0.12 + 0.88 * u ** 1.3) * (1 - 0.35 * sst(0.9, 1, u)); b[2] = a[2] * 0.36;
      a[3] = lerp(0.45, 1, u); b[3] = 1;
      a[4] = b[4] = 0.95 * sst(0, 0.18, u);
      a[5] = lerp(0.5, 0.02, u); b[5] = a[5] * 0.6;
      a[6] = b[6] = u;
    }
    o.strip(wide, n + 1, sd, 1.6, t * 0.004, 0.12);
    o.strip(core, n + 1, sd + 3, 2.2, t * 0.006, 0.1);
  }
  way(c, Math.max(0, v - 0.015)); const ax = P.x, ay = P.y;
  way(c, Math.min(1, v + 0.015)); const r = Math.atan2(P.y - ay, P.x - ax);
  way(c, v); const { x, y } = P;
  o.q(K.GLOW, x, y, 40 * z, 40 * z, 0, 0.6, 0.95, 0.45);
  o.q(K.FLAME, x, y, 25 * z * k, 21 * z * k, r, 0.85, 1, 0.15, sd, 0.18, 1, t * 0.0016);
  o.q(K.GLOW, x, y, 15 * z * k, 13 * z * k, r, 1, 1.25, 0.15);
  for (let i = 0; i < 7; i++) {
    const w = v - 0.26 * (0.15 + 0.85 * R(i, sd)), g = (v - w) / 0.26;
    if (w <= 0) continue;
    way(c, w);
    const q = 2.6 * (1 - g * 0.6) * z * 2.6;
    o.q(K.GLOW, P.x + (R(i, sd + 1) - 0.5) * 34 * g, P.y + (R(i, sd + 2) - 0.5) * 34 * g, q, q, 0, 0.7, 0.7 * (1 - g), 0.4);
  }
}

/** The Taunt shield's outline, from the top round to the top. */
const SHIELD = [[0, -80], [30, -66], [57, -62], [57, -30], [56, 2], [50, 28], [34, 52], [0, 74], [-34, 52], [-50, 28], [-56, 2], [-57, -30], [-57, -62], [-30, -66], [0, -80]] as const;
/** The light on the card's edge: `m` of the way round, both ways from the Attack. */
export function edge(o: FireBuf, c: Soul, m: number, w: number, al: number, sd: number, t: number): void {
  if (al <= 0.01 || m <= 0.02) return;
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = wide[i]!, b = core[i]!;
    let end = 1;
    if (c.taunt) { const q = u * 14, k = Math.min(13, Math.floor(q)), f = q - k, A = SHIELD[k]!, B = SHIELD[k + 1]!; on(c, lerp(A[0], B[0], f) * 1.08, lerp(A[1], B[1], f) * 1.08); end = sst(0, 0.5, m); }
    else { const g = G0 + Math.PI * m * (u * 2 - 1); on(c, Math.cos(g) * 69, Math.sin(g) * 82); if (m < 1) end = sst(0, 0.12, u) * sst(1, 0.88, u); }
    a[0] = b[0] = P.x; a[1] = b[1] = P.y; a[2] = w * c.s; b[2] = a[2] * 0.38;
    a[3] = 0.85; b[3] = 1; a[4] = b[4] = al * end; a[5] = 0.12; b[5] = 0.1; a[6] = b[6] = u * m;
  }
  o.strip(wide, N + 1, sd, 1.6, t * 0.0025, 0.25);
  o.strip(core, N + 1, sd + 2, 2, t * 0.004, 0.15);
}

export function spray(o: FireBuf, b: number, x: number, y: number, n: number, sd: number, sp: number, life: number, size: number): void {
  if (b < 0) return;
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.45 + 0.75 * R(k, sd)));
    if (p >= 1) continue;
    const a = (R(k, sd + 1) * 2 - 1) * Math.PI, s = sp * (0.25 + 0.95 * R(k, sd + 2)), q = Math.exp(-b * 0.0075), f = (1 - q) / 7.5, z = size * (2 + 3 * R(k, sd + 3)) * (1 - p * 0.6);
    o.q(K.SPARK, x + Math.cos(a) * s * f, y + Math.sin(a) * s * f, z * 1.6 + s * q * 0.026, z, a, 1 - p * 0.5, sst(1, 0.6, p), 0.35, k);
  }
}
export function dust(o: FireBuf, b: number, x: number, y: number, n: number, sd: number, far: number, life: number): void {
  if (b < 0) return;
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.5 + 0.5 * R(k, sd)));
    if (p >= 1) continue;
    const a = R(k, sd + 2) * TAU, r = far * eOut(p) * (0.25 + 0.9 * R(k, sd + 4)), z = (1.6 + 2.4 * R(k, sd + 5)) * (1 - p * 0.5), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
    o.q(K.GLOW, X, Y, z * 3.2, z * 3.2, 0, 0.5, 0.5 * (1 - p), 0.5, k);
    o.q(K.GLOW, X, Y, z * 1.4, z * 1.4, 0, 1, sst(1, 0.5, p), 0.3, k);
  }
}
/** A flash, a star and what flies off it. */
export function burst(o: FireBuf, b: number, x: number, y: number, n: number, sd: number, z: number): void {
  if (b < 0) return;
  const f = Math.exp(-b * 0.012), r = (90 + 60 * eOut(b / 250)) * z;
  o.q(K.GLOW, x, y, 125 * z, 125 * z, 0, 0.5, 0.75 * f, 0.4);
  o.q(K.STAR, x, y, r, r, 0.4, 1, f, 0.3, sd);
  spray(o, b, x, y, n, sd * 5 + 2, 620 * z, 420, 1.1);
  dust(o, b - 30, x, y, n, sd * 3 + 9, 110 * z, 760);
}

/** Everything at `t`. `at`: the flame. `hand`: you cast it (else it opens at `LANTERN.caster`). */
export function drawLantern(over: FireBuf, under: FireBuf, t: number, at: Pt, hand: boolean, souls: readonly Soul[], lite = false): void {
  const z = back(seg(t, 60, 210), 1.6) * (1 + 0.35 * bell(t, 190, 235, 320)), al = (hand ? sst(60, 130, t) : sst(LANTERN.caster, LANTERN.caster + 45, t)) * (1 - sst(235, 330, t));
  if (al > 0.01) {
    const k = 1 + 0.07 * Math.sin(t * 0.033), { x, y } = at;
    over.q(K.GLOW, x, y, 92 * z, 92 * z, 0, 0.45, 0.75 * al, 0.45);
    over.q(K.FLAME, x, y, 46 * z * k, 46 * z * k, t * 0.002, 0.8, al, 0.15, 3, 0.12, 1, t * 0.0014);
    over.q(K.GLOW, x, y, 25 * z * k, 25 * z * k, 0, 1, 1.25 * al, 0.15);
    over.q(K.STAR, x, y, 72 * z, 72 * z, 0.3 + t * 0.0005, 0.95, 0.55 * al, 0.35, 4);
  }
  if (t > LANTERN.leave && t < LANTERN.leave + 800) burst(over, t - LANTERN.leave, at.x, at.y, 16, 3, 0.55);
  const n = lite || souls.length > 8 ? 13 : N;
  for (const c of souls) {
    if (t > c.leave && t < c.land) {
      const arr = c.land - LANTERN.turn, v = t < arr ? CUT * seg(t, c.leave, arr) ** 0.85 : CUT + (1 - CUT) * seg(t, arr, c.land);
      drawSoul(v > 0.94 ? over : under, c, v, 1.05 * back(seg(t, c.leave, c.leave + 110), 1.4), c.k * 7 + 2, t, n);
    }
    const b = t - c.land;
    if (b < 0 || b > LANTERN.tail) continue;
    const a = sst(0, 60, b) * (1 - sst(260, 640, b)), sd = c.k * 5 + 3;
    under.q(K.GLOW, c.x, c.y, 122 * c.s, 132 * c.s, 0, 0.42, 0.8 * a, 0.4);
    edge(under, c, eOut(seg(b, 0, 190)), 18 * (1 - 0.35 * clamp((b - 200) / 500)), a, sd, b);
    on(c, COIN.x, COIN.y);
    const { x, y } = P;
    over.q(K.GLOW, x, y, 46, 46, 0, 0.75, 0.75 * Math.exp(-b * 0.012), 0.4);
    spray(over, b, x, y, 9, sd * 3 + 1, 250, 340, 0.8);
    dust(over, b, x, y, 10, sd * 5 + 2, 60, 620);
  }
}
/** When the last light is gone. */
export const lanternEnd = (souls: readonly Pick<Soul, 'land'>[]): number => souls.reduce<number>((m, c) => Math.max(m, c.land + LANTERN.tail), LANTERN.alone);
