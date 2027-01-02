/**
 * THE CORE'S TWO SCENES, the picture (R-FX-CORE-SHARD-01). A SHARD GOES IN ("Into Its Socket", owner 2026-12-27): it rises out of Nexus's
 * hero power, lands in its own socket, and its power climbs up through the Core. SIX COME BACK (owner 2026-12-27: "looks great for the awakening"): the Shards you fed the Core come back out,
 * hang round it and slam in together, and the Core is its Awakening.
 *
 * A pure function of time and place. Units: a minion `UNIT` wide (`lanternDraw.ts`). THE TABLE RULE: everything lies flat round the card.
 */
import { type FireBuf, type Fuel, K, R, RAMP_STEP, type Ramp, type StripPoint } from '../felFire/fireMesh';
import { back, clamp, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';

const TAU = Math.PI * 2;
/** Each Shard's own colours, from its picture. An Awakening wears the colours of the Shard it adds. */
const COLOURS: Record<string, Ramp> = {
  shard_stone: ['#1c1208', '#6b4a22', '#e09a2e', '#ffdf9a', '#fffaf0'], shard_pulse: ['#04200a', '#0f7a2a', '#3fe05a', '#b9ffb0', '#fbfff8'],
  shard_ember: ['#260600', '#b02c00', '#ff7a12', '#ffd077', '#fffbef'], shard_battle: ['#04182c', '#1a5f96', '#4fb9ee', '#c2ecff', '#ffffff'],
  shard_surge: ['#020c34', '#0b45c8', '#219bff', '#a5e2ff', '#ffffff'], shard_mirror: ['#0a1a20', '#4a7f86', '#b9e6df', '#eefff6', '#ffffff'],
  shard_frothing: ['#2a1200', '#a85a04', '#f8a81c', '#ffe6a0', '#ffffff'], shard_spellbound: ['#04083a', '#1a35c0', '#3f7bff', '#b0d0ff', '#ffffff'],
  shard_hungry: ['#16002c', '#5a12a8', '#a03cf0', '#dcb0ff', '#fbf4ff'],
  shard_boundless: ['#2c0418', '#b01a66', '#ff5fa8', '#ffc4e0', '#fff8fc'],
  shard_tampered: ['#2a0404', '#b8180c', '#ff4a24', '#ffc08a', '#fff8ee'], shard_giant: ['#031c06', '#0a6a1c', '#2fc944', '#a4ff9c', '#f8fff5'],
  shard_twin: ['#0a2002', '#3a8a0c', '#86e83a', '#dcffa8', '#fdfff4'], shard_resonant: ['#02201f', '#0a7f80', '#22d2cc', '#a8fbf4', '#fafffe'],
};
/** A Shard's main colour. */
export const shardColour = (id: string): string => COLOURS[id]?.[2] ?? '#ffffff';
const ORDER = Object.keys(COLOURS);
export const CORE_FUEL: Fuel = { ramp: COLOURS.shard_pulse!, ramps: ORDER.map((k) => COLOURS[k]!), dark: 'vec3(.02, .03, .02)', smoky: true };

/** In ms. SHARD: out of the hero power by `out`, over its socket at `over`, in it at `set`, its power climbs from `climb`, the Core is full
 *  and shows its new face at `land`. WAKE: the Shards leave one by one, `slam`. */
export const SHARD = { out: 150, over: 450, drop: 470, set: 560, climb: 630, land: 850, end: 1500 } as const;
export const WAKE = { first: 60, step: 52, rush: 765, slam: 860, end: 1900 } as const;
/** THE ROW IS FULL (owner 2026-12-29: "an animation for when you fill the 6 slots and it triggers the awaken, but it should be minimal"): the six
 *  sockets light, the Core draws in, and at `beat` it lets go of one pulse. The choice opens at `open`, on the pulse. */
export const STIR = { beat: 260, open: 430, end: 900 } as const;
/** THE SHOP FEEDS A SHARD (R-FX-SHARD-UP-01): light leaves the Upgrade button and is in the card at `hit`, where its new number stands for `shown`. */
export const FEED = { hit: 430, end: 1050, step: 95, shown: 1050 } as const;
/** HER OWN SPELLS DEAL SHARDS IN (R-FX-CORE-SPELL-01): the Shop's own deal, and each Shard lands in its colour at `hit`. `step`: between two. */
export const DEALT = { hit: 255, step: 36, end: 720 } as const;
/** Two Shards added at once (the Twin Core) go in this far apart. */
export const PAIR_GAP = 130;

export interface Pt { x: number; y: number }
/** The Core this frame: where, how big, and whether it wears the Taunt shield. */
export interface CoreAt extends Pt { s: number; taunt: boolean; /** It is a Shard for sale: the arch, not the oval. */ arch?: boolean }
/** A crystal on the table: `z` its size, `lift` its height above it, `flash` how white. */
export type Gem = (id: string, x: number, y: number, z: number, rot: number, lift: number, flash: number) => void;
export interface Sheets { under: FireBuf; back: FireBuf; over: FireBuf; gem: Gem }

/** One set of colours on one sheet. */
class Ink {
  private base = 0;
  constructor(private b: FireBuf) {}
  to(b: FireBuf, id: string): this { this.b = b; this.base = Math.max(0, ORDER.indexOf(id.startsWith('shard_') ? id : `shard_${id}`)) * RAMP_STEP; return this; }
  q(kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, al: number, add: number, sd = 0, p0 = 0, p1 = 1, p2 = 0): void { this.b.q(kind, x, y, w, h, rot, heat, al, add, this.base + (sd % RAMP_STEP), p0, p1, p2); }
  strip(p: readonly StripPoint[], n: number, sd: number, f: number, ph: number, add: number): void { this.b.strip(p, n, this.base + (sd % RAMP_STEP), f, ph, add); }
  thread(p: Float32Array, n: number, al: number, sd: number, ph: number): void { this.b.ribbon(K.THREAD, p, n, 1, al, 0.45, this.base + (sd % RAMP_STEP), 1.2, ph); }
}
let U: Ink, B: Ink, O: Ink;
function sheets(o: Sheets, id: string): void {
  U = (U ?? new Ink(o.under)).to(o.under, id); B = (B ?? new Ink(o.back)).to(o.back, id); O = (O ?? new Ink(o.over)).to(o.over, id);
}

const N = 28;
const wide: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const thin: StripPoint[] = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
/** The crystal in the pictures leans right; this stands it up. */
const UP = -0.5;
const bell = (t: number, a: number, b: number, c: number): number => (t < b ? sst(a, b, t) : 1 - sst(b, c, t));
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const hop = (t: number, h: number): number => (t < 0 ? 0 : h * Math.abs(Math.sin(t * 0.022)) * Math.exp(-t * 0.007));

function spray(e: Ink, b: number, x: number, y: number, n: number, sd: number, sp: number, life: number, size: number): void {
  if (b < 0) return;
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.45 + 0.75 * R(k, sd)));
    if (p >= 1) continue;
    const a = (R(k, sd + 1) * 2 - 1) * Math.PI, s = sp * (0.25 + 0.95 * R(k, sd + 2)), q = Math.exp(-b * 0.0075), f = (1 - q) / 7.5, z = size * (2 + 3 * R(k, sd + 3)) * (1 - p * 0.6);
    e.q(K.SPARK, x + Math.cos(a) * s * f, y + Math.sin(a) * s * f, z * 1.6 + s * q * 0.026, z, a, 1 - p * 0.5, sst(1, 0.6, p), 0.35, k);
  }
}
function dust(e: Ink, b: number, x: number, y: number, n: number, sd: number, far: number, life: number): void {
  if (b < 0) return;
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.5 + 0.5 * R(k, sd)));
    if (p >= 1) continue;
    const a = R(k, sd + 2) * TAU, r = far * eOut(p) * (0.25 + 0.9 * R(k, sd + 4)), z = (1.6 + 2.4 * R(k, sd + 5)) * (1 - p * 0.5), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
    e.q(K.GLOW, X, Y, z * 3.2, z * 3.2, 0, 0.5, 0.5 * (1 - p), 0.5, k);
    e.q(K.GLOW, X, Y, z * 1.4, z * 1.4, 0, 1, sst(1, 0.5, p), 0.3, k);
  }
}
const P: Pt = { x: 0, y: 0 };
/** Light trailing a crystal along `path` (which writes `P`), from `tail` to `head` of the way. */
function comet(e: Ink, path: (v: number) => void, head: number, tail: number, w: number, al: number, sd: number, t: number): void {
  if (head - tail < 0.015 || al <= 0.01) return;
  for (let i = 0; i <= N; i++) {
    const v = i / N, a = wide[i]!, b = thin[i]!;
    path(lerp(tail, head, v));
    a[0] = b[0] = P.x; a[1] = b[1] = P.y; a[2] = w * (0.12 + 0.88 * v ** 1.3) * (1 - 0.35 * sst(0.9, 1, v)); b[2] = a[2] * 0.36;
    a[3] = lerp(0.45, 1, v); b[3] = 1; a[4] = b[4] = al * sst(0, 0.18, v); a[5] = lerp(0.5, 0.02, v); b[5] = a[5] * 0.6; a[6] = b[6] = v;
  }
  e.strip(wide, N + 1, sd, 1.6, t * 0.004, 0.12);
  e.strip(thin, N + 1, sd + 3, 2.2, t * 0.006, 0.1);
}
/** The Taunt shield's outline, from the top round to the top. The light sits just behind the frame's own edge: outside it, it reads as a
 *  second outline (owner 2026-12-27: "there are 2 lines for the taunt one which looks bad"). */
const SHIELD = [[0, -80], [30, -66], [57, -62], [57, -30], [56, 2], [50, 28], [34, 52], [0, 74], [-34, 52], [-50, 28], [-56, 2], [-57, -30], [-57, -62], [-30, -66], [0, -80]] as const;
/** A point on the card's edge: `v` from the top, 1 and -1 the bottom. `out`: how far outside it. */
function edgeAt(c: CoreAt, v: number, out: number): void {
  if (c.arch) { // up the middle, round the bow, down the side, round the corner, along the bottom
    const r = 68 + out, z = 6 + out * 0.6, bow = (r * Math.PI) / 2, side = bow + 94 + out - z, turn = side + (z * Math.PI) / 2, d = Math.abs(v) * (turn + r - z), k = v < 0 ? -1 : 1;
    const g = Math.min(1, d / bow) * (Math.PI / 2), h = d > side ? Math.min(1, (d - side) / (turn - side)) * (Math.PI / 2) : 0, foot = 81 + out;
    P.x = c.x + k * (d < side ? Math.sin(g) * r : d < turn ? r - z + Math.cos(h) * z : r - z - (d - turn)) * c.s;
    P.y = c.y + (d < bow ? -13 - Math.cos(g) * r : d < side ? -13 + d - bow : foot - z + Math.sin(h) * z) * c.s;
    return;
  }
  if (c.taunt) {
    const q = v >= 0 ? v * 7 : 14 + v * 7, k = Math.min(13, Math.floor(q)), f = q - k, a = SHIELD[k]!, b = SHIELD[k + 1]!, z = c.s * (0.97 + out / 70);
    P.x = c.x + lerp(a[0], b[0], f) * z; P.y = c.y + lerp(a[1], b[1], f) * z;
    return;
  }
  const g = -Math.PI / 2 + Math.PI * v;
  P.x = c.x + Math.cos(g) * (67 + out) * c.s; P.y = c.y + Math.sin(g) * (80 + out) * c.s;
}
/** The light on the card's edge, `m` of the way down both sides from the top. */
function rim(e: Ink, c: CoreAt, m: number, w: number, al: number, sd: number, t: number, out = 0): void {
  if (al <= 0.01 || m <= 0.02) return;
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = wide[i]!, b = thin[i]!, end = m < 0.99 ? sst(0, 0.12, u) * sst(1, 0.88, u) : 1;
    edgeAt(c, Math.max(-0.9999, Math.min(0.9999, m * (u * 2 - 1))), out);
    a[0] = b[0] = P.x; a[1] = b[1] = P.y; a[2] = w * c.s; b[2] = a[2] * 0.38;
    a[3] = 0.85; b[3] = 1; a[4] = b[4] = al * end; a[5] = 0.12; b[5] = 0.1; a[6] = b[6] = u * m;
  }
  e.strip(wide, N + 1, sd, 1.6, t * 0.0025, 0.25);
  e.strip(thin, N + 1, sd + 2, 2, t * 0.004, 0.15);
}
const BOLT = new Float32Array(4 * 13);
function bolt(x0: number, y0: number, x1: number, y1: number, sd: number, t: number, al: number, w: number): void {
  const s = sd * 31 + Math.floor(t / 42), dx = x1 - x0, dy = y1 - y0;
  for (let i = 0; i <= 12; i++) {
    const v = i / 12, k = (R(i, s) - 0.5) * 0.4 * Math.sin(v * Math.PI), o = i * 4;
    BOLT[o] = x0 + dx * v - dy * k; BOLT[o + 1] = y0 + dy * v + dx * k; BOLT[o + 2] = w * (0.6 + 0.6 * R(i, s + 1)) * (1 - 0.75 * v); BOLT[o + 3] = v;
  }
  O.thread(BOLT, 13, al, sd, t * 0.004);
}

/** What each Shard leaves on the Core for a third of a second, `b` ms after it went in. */
function touch(c: CoreAt, b: number, id: string): void {
  if (b < 0 || b > 760) return;
  const { x, y, s: z } = c;
  const ring = (delay: number, far: number): void => { const q = (b - delay) / 430; if (q > 0 && q < 1) rim(U, c, 1, 11 * (1 - q) + 2, 0.8 * (1 - q), 3, b, far * eOut(q)); };
  if (id === 'shard_stone') {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU + R(k, 2), q = clamp(b / (420 + 120 * R(k, 3))), d = eOut(q);
      if (q < 1) U.q(K.SMOKE, x + Math.cos(a) * (66 + 42 * d) * z, y + Math.sin(a) * (76 + 34 * d) * z, 26 + 22 * d, 22 + 18 * d, a, 0.55, 0.5 * (1 - q), 0.05, k, 0.25 + 0.5 * q);
    }
    spray(O, b, x, y, 14, 31, 460, 330, 1.1);
  } else if (id === 'shard_battle') {
    for (const s of [-1, 1]) {
      const wait = s > 0 ? 70 : 0, q = seg(b, 40 + wait, 230 + wait);
      if (q <= 0 || q >= 1) continue;
      const u = eOut(q), al = 1 - sst(0.75, 1, q), path = (v: number): void => { P.x = x + s * (-92 + 184 * v) * z; P.y = y + (-70 + 140 * v) * z; };
      comet(O, path, u, Math.max(0, u - 0.55), 12, al, s > 0 ? 21 : 22, b);
      path(u); O.q(K.GLOW, P.x, P.y, 24, 24, 0, 0.9, 0.9 * al, 0.3);
    }
  } else if (id === 'shard_surge') {
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4 + 0.5 + Math.floor(b / 90) * 0.8, al = (1 - sst(260, 460, b)) * (R(k, Math.floor(b / 60)) > 0.35 ? 1 : 0.25);
      bolt(x + Math.cos(a) * 58 * z, y + Math.sin(a) * 68 * z, x + Math.cos(a + 0.9) * 80 * z, y + Math.sin(a + 0.9) * 92 * z, k + 3, b, al, 7);
    }
  } else if (id === 'shard_mirror') {
    // out to both neighbours at once
    for (const k of [-1, 1]) {
      const u = eOut(seg(b, 20, 380)), al = 1 - sst(300, 520, b);
      const path = (v: number): void => { P.x = x + lerp(k * 18, k * 128, v) * z; P.y = y - 18 * Math.sin(v * Math.PI) * z; };
      comet(O, path, u, Math.max(0, u - 0.6), 14, al, k > 0 ? 21 : 22, b);
      path(u); O.q(K.GLOW, P.x, P.y, 26, 26, 0, 0.9, 0.9 * al, 0.3);
    }
  } else if (id === 'shard_frothing') {
    // foam wells out all round it, bubbles popping in it
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU + R(k, 2) * 0.4, q = clamp(b / (420 + 180 * R(k, 3))), d = eOut(q), r = (15 + 13 * R(k, 4)) * Math.sin(Math.PI * Math.min(1, 0.25 + q));
      if (q < 1) U.q(K.PUFF, x + Math.cos(a) * (62 + 30 * d) * z, y + Math.sin(a) * (72 + 28 * d) * z, r * 1.5, r * 1.4, a, 0.95, 0.85 * (1 - q), 0.2, k, 0.2 + 0.4 * q, 1, b * 0.0004);
    }
    dust(O, b, x, y, 22, 43, 118, 620);
  } else if (id === 'shard_spellbound') {
    // glints run round its edge, one after another
    for (let k = 0; k < 8; k++) {
      const q = seg(b, k * 34, 220 + k * 34);
      if (q <= 0 || q >= 1) continue;
      edgeAt(c, k < 4 ? k / 4 : k / 4 - 2, 2);
      const r = 32 * Math.sin(q * Math.PI); O.q(K.STAR, P.x, P.y, r, r, 0.4, 1, 1, 0.3, k); O.q(K.GLOW, P.x, P.y, r * 0.8, r * 0.8, 0, 0.7, 0.8, 0.35);
    }
  } else if (id === 'shard_hungry') {
    // it bites: light is dragged in from all round
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU + R(k, 5) * 0.3, q = seg(b, (k % 3) * 30, 330 + (k % 3) * 40), far = lerp(126, 58, q * q);
      if (q > 0 && q < 1) U.q(K.SPARK, x + Math.cos(a) * far * z, y + Math.sin(a) * far * 1.12 * z, 46 * (0.5 + q), 9, a, 0.85, 0.95 * Math.sin(q * Math.PI), 0.3, k);
    }
    ring(300, 26);
  } else if (id === 'shard_ember' || id === 'shard_tampered') {
    const red = id === 'shard_tampered';
    spray(O, b, x, y, red ? 34 : 26, 17, red ? 520 : 430, 520, 1.15);
    if (red) for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3, q = seg(b, 0, 460), d = eOut(q); if (q < 1) O.q(K.STAR, x + Math.cos(a) * (50 + 62 * d) * z, y + Math.sin(a) * (58 + 58 * d) * z, 30 * (1 - q), 30 * (1 - q), 0.4, 1, 1 - q, 0.3, k); }
  } else if (id === 'shard_resonant') { for (const k of [0, 1, 2]) ring(k * 95, 34 + 12 * k); // a struck tuning fork
  } else { ring(0, 44); if (id === 'shard_giant' || id === 'shard_twin' || id === 'shard_boundless') ring(130, 54); }
}

/** The Shard's own socket, and the sockets that feed the Core with it, from the Core's middle. */
export interface Row { to: Pt; feed: readonly Pt[] }
const SOCKET = 28, ONE: Pt[] = [{ x: 0, y: 0 }];
/** One Shard going in. `from`: the middle of the hero power (null: it forms above the Core). */
export function drawShard(o: Sheets, t: number, id: string, from: Pt | null, c: CoreAt, row: Row): void {
  if (t < 0 || t > SHARD.end) return;
  sheets(o, id);
  const S = row.to, sx = c.x + S.x * c.s, sy = c.y + S.y * c.s, fx = from ? from.x : c.x, fy = from ? from.y : c.y - 134;
  if (t < 620) {
    // the hero power lets it go
    U.q(K.GLOW, fx, fy, 112, 112, 0, 0.5, 0.95 * bell(t, 0, 90, 430), 0.4);
    O.q(K.GLOW, fx, fy, 46, 46, 0, 0.75, 0.6 * bell(t, 0, 60, 260), 0.4);
    O.q(K.STAR, fx, fy, 60 + 60 * eOut(t / 260), 60 + 60 * eOut(t / 260), 0.4, 0.95, 0.9 * Math.exp(-t * 0.01), 0.3, 4);
    dust(O, t - 40, fx, fy, 18, 4, 86, 540);
  }
  if (t < SHARD.set) {
    // over the table to the row, a breath above its socket, then in
    const v = eIO(seg(t, SHARD.out - 30, SHARD.over)), up = back(seg(t, 20, 210), 1.3), drop = seg(t, SHARD.drop, SHARD.set) ** 2.4;
    const hx = sx - 6, hy = sy - 62, arc = 60 + 0.08 * Math.hypot(hx - fx, hy - fy), path = (u: number): void => { P.x = lerp(fx, hx, u); P.y = lerp(fy, hy, u) - arc * Math.sin(u * Math.PI); };
    path(v); const x = lerp(P.x, sx, drop), y = lerp(P.y, sy, drop), z = lerp(lerp(34, 104, up), SOCKET, drop), lift = lerp(84 * up, 0, drop);
    if (t > 20) {
      B.q(K.GLOW, x, y, z * 0.62, z * 0.66, 0, 0.55, 0.75 * up, 0.4);
      if (v > 0 && v < 1) comet(B, path, v, Math.max(0, v - 0.4), 30, 0.8 * (1 - sst(0.86, 1, v)), 9, t);
      if (v > 0.05) for (let k = 0; k < 11; k++) { // glints it sheds on the way
        const w = v - 0.4 * (0.1 + 0.9 * R(k, 6)), q = (v - w) / 0.4;
        if (w <= 0 || v >= 1) continue;
        path(w); const r = 7 * (1 - q); O.q(K.GLOW, P.x + (R(k, 7) - 0.5) * 44 * q, P.y + (R(k, 8) - 0.5) * 44 * q, r, r, 0, 0.9, 0.9 * (1 - q), 0.35);
      }
      o.gem(id, x, y, z, UP * sst(90, 410, t), lift, 0.8 * bell(t, 20, 70, 240) + 0.3 * drop);
    }
    return;
  }
  const a = t - SHARD.set, { x, y, s } = c;
  if (a < 620) {
    // the socket takes it
    const f = Math.exp(-a * 0.0075), r = 40 + 26 * eOut(a / 220);
    O.q(K.GLOW, sx, sy, 36, 36, 0, 0.75, 0.9 * f * sst(560, 300, a), 0.4); O.q(K.STAR, sx, sy, r, r, 0.4, 1, Math.exp(-a * 0.012), 0.3, 7); spray(O, a, sx, sy, 8, 41, 230, 300, 0.8);
  }
  // its power climbs into the Core; the Shard that fills the row takes every socket with it
  const many = row.feed.length > 1, feed = many ? row.feed : ONE;
  if (!many) ONE[0] = S;
  if (t < SHARD.land + 40) for (let i = 0; i < feed.length; i++) {
    const X = c.x + feed[i]!.x * s, Y = c.y + feed[i]!.y * s, t0 = SHARD.set + 40 + (Math.abs(feed[i]!.x - S.x) / 28) * 22;
    const head = eIO(seg(t, t0, t0 + 210)), tail = eIO(seg(t, t0 + 130, SHARD.land + 20)), ex = x + (X - x) * 0.25;
    if (head - tail > 0.02) comet(O, (u) => { const w = 1 - u, p = w * w * w, q = 3 * w * w * u, g = 3 * w * u * u, h = u * u * u; P.x = p * X + q * X + g * ex + h * x; P.y = p * (Y - 4) + q * (Y - 44) + g * (y + 70 * s) + h * (y + 30 * s); }, head, tail, many ? 11 : 17, 1, i * 4 + 2, t);
    if (many) O.q(K.GLOW, X, Y, 26, 26, 0, 0.8, 0.8 * bell(t, t0 - 20, t0 + 30, t0 + 260), 0.35);
  }
  if (t < SHARD.land) {
    const g = eIO(seg(t, SHARD.climb, SHARD.land)), k = 0.6 + 0.4 * g;
    U.q(K.GLOW, x, y, 130 * k * s, 140 * k * s, 0, 0.5, 0.95 * g, 0.4);
    if (g > 0) {
      const line = y + (84 - 168 * g) * s, w = (70 * Math.sqrt(Math.max(0, 1 - ((line - y) / (90 * s)) ** 2)) + 4) * s;
      O.q(K.GLOW, x, line, w * 1.1, 20, 0, 0.9, 0.95, 0.35); O.q(K.GLOW, x, line, w * 1.25, 5, 0, 1, 1, 0.2);
      for (let i = 0; i < 10; i++) { const q = (t * 0.004 + R(i, 2)) % 1, r = 5 * (1 - q); O.q(K.GLOW, x + (R(i, 3) - 0.5) * 90 * s, line - 26 * q, r, r, 0, 1, 0.9 * (1 - q) * g, 0.3); }
    }
    return;
  }
  // full: light behind the card and none on its edge, so a Taunt shield never gets a second outline
  const b = t - SHARD.land, r = 135 + 85 * eOut(b / 260), z = 1.05 * s;
  U.q(K.GLOW, x, y, 165 * z, 172 * z, 0, 0.5, 1.1 * Math.exp(-b * 0.0048) * sst(SHARD.end - SHARD.land, 420, b), 0.4);
  U.q(K.STAR, x, y, r * z, (r + 7) * z, 0.4, 0.95, 1.15 * Math.exp(-b * 0.0085), 0.3, 6);
  touch(c, b, id);
}

/** Light from `from` (the middle of the Upgrade button) into the Shard on `c`, laid out in the Shop's own px. */
export function drawFeed(o: Sheets, t: number, id: string, from: Pt | null, c: CoreAt): void {
  if (t < 0 || t > FEED.end) return;
  sheets(o, id);
  if (from && t < FEED.hit + 140) {
    const lit = bell(t, 0, 60, 360), tx = c.x, ty = c.y - 62 * c.s, head = eIO(seg(t, 20, FEED.hit)), tail = eIO(seg(t, 150, FEED.hit + 130));
    U.q(K.GLOW, from.x, from.y, 96, 96, 0, 0.5, 0.9 * lit, 0.4); O.q(K.GLOW, from.x, from.y, 44, 44, 0, 0.9, 0.7 * lit, 0.4);
    // along the top of the board, then down into the card
    const path = (u: number): void => { const w = 1 - u, p = w * w * w, q = 3 * w * w * u, g = 3 * w * u * u, h = u * u * u; P.x = p * from.x + q * (from.x + 153) + g * (tx + 6) + h * tx; P.y = p * from.y + q * (from.y + 72) + g * (ty - 164) + h * ty; };
    comet(O, path, head, tail, 17, sst(FEED.hit + 70, FEED.hit - 30, t), 9, t);
    if (t < FEED.hit) { path(head); O.q(K.GLOW, P.x, P.y, 34, 34, 0, 0.8, 0.95, 0.4); O.q(K.GLOW, P.x, P.y, 14, 14, 0, 1, 1, 0.3); }
    for (let k = 0; k < 14; k++) { // glints it sheds on the way
      const w = R(k, 6) * 0.92, q = (head - w) * 2.2;
      if (q <= 0 || q >= 1) continue;
      path(w); const r = 7 * (1 - q); O.q(K.GLOW, P.x + (R(k, 7) - 0.5) * 50 * q, P.y + (R(k, 8) - 0.5) * 50 * q, r, r, 0, 0.9, 0.9 * (1 - q), 0.35);
    }
  }
  const b = t - FEED.hit, q = seg(b, 60, 560);
  if (b < -30) return;
  U.q(K.GLOW, c.x, c.y, 128 * c.s, 138 * c.s, 0, 0.5, 0.9 * bell(b, -30, 90, 560), 0.4);
  rim(U, c, 1, 15, bell(b, -30, 50, 430), 5, t, 3);
  if (q > 0 && q < 1) rim(U, c, 1, 10 * (1 - q) + 2, 0.8 * (1 - q), 3, t, 34 * eOut(q));
}
/** The Shard drinks it in. */
export const feedPose = (t: number): { s: number; y: number } => { const b = t - FEED.hit; return { s: b < 0 ? 1 : 1 + 0.06 * Math.exp(-b * 0.0105) * Math.sin(b * 0.024) * 1.5 * (1 - sst(480, 600, b)), y: 0 }; };

/** A Shard a spell dealt into the Shop: `hit` is when it lands. With a `from` (the Core), a streak of light runs from there into it first. */
export function drawDealt(o: Sheets, t: number, id: string, from: Pt | null, c: CoreAt, hit: number): void {
  const b = t - hit;
  if (t < 0 || b > DEALT.end - DEALT.hit) return;
  sheets(o, id);
  if (from && b < 120) {
    const path = (u: number): void => { const bow = Math.sin(u * Math.PI) * 34; P.x = lerp(from.x, c.x, u) + (c.x < from.x ? -bow : bow); P.y = lerp(from.y, c.y, u); };
    U.q(K.GLOW, from.x, from.y, 110, 110, 0, 0.5, 0.7 * bell(t, 0, 60, 300), 0.4);
    comet(O, path, eIO(seg(t, 0, hit)), eIO(seg(t, 90, hit + 110)), 15, sst(120, 0, b), 9, t);
  }
  if (b < -20) return;
  const q = seg(b, 0, 380);
  U.q(K.GLOW, c.x, c.y, 122 * c.s, 132 * c.s, 0, 0.5, 0.85 * bell(b, -20, 60, 440), 0.4);
  rim(U, c, 1, 13, bell(b, -20, 40, 320), 5, t, 3);
  if (q > 0 && q < 1) rim(U, c, 1, 9 * (1 - q) + 2, 0.7 * (1 - q), 3, t, 28 * eOut(q));
}

/** The row is full: `six` in socket order, their places in `feed` (from the Core's middle). */
export function drawStir(o: Sheets, t: number, six: readonly string[], c: CoreAt, feed: readonly Pt[]): void {
  if (t < 0 || t > STIR.end) return;
  const lit = bell(t, 0, STIR.beat, STIR.beat + 380);
  feed.forEach((p, i) => { sheets(o, six[i] ?? 'shard_stone'); const x = c.x + p.x * c.s, y = c.y + p.y * c.s; O.q(K.GLOW, x, y, 34, 34, 0, 0.8, 0.85 * lit, 0.4); });
  sheets(o, 'shard_stone'); // the sockets' own gold: what it will become is not chosen yet
  const b = t - STIR.beat, q = clamp(b / 520);
  U.q(K.GLOW, c.x, c.y, 150 * c.s, 160 * c.s, 0, 0.5, b < 0 ? 0.7 * sst(0, STIR.beat, t) : 0.95 * Math.exp(-b * 0.006) * sst(STIR.end - STIR.beat, 380, b), 0.4);
  if (b > 0 && q < 1) rim(U, c, 1, 12 * (1 - q) + 2, 0.85 * (1 - q) * sst(0, 0.08, q), 3, t, 46 * eOut(q));
}

const SPOT = [-140, -90, -40, 40, 90, 140].map((a) => (a * Math.PI) / 180);
/** The Awakening. `six`: the Shards it was fed, at most six. `to`: the Awakening it becomes. */
export function drawWake(o: Sheets, t: number, six: readonly string[], to: string, c: CoreAt): void {
  if (t < 0 || t > WAKE.end) return;
  const { x: cx, y: cy, s } = c;
  if (t < WAKE.slam) {
    const g = seg(t, WAKE.rush, WAKE.slam) ** 2.2, pull = sst(620, 755, t) * (1 - g);
    sheets(o, to);
    U.q(K.GLOW, cx, cy, 130 * s, 140 * s, 0, 0.45, 0.8 * sst(60, 460, t), 0.4);
    rim(U, c, sst(300, 760, t), 13, 0.9 * sst(300, 420, t), 5, t);
    six.forEach((id, i) => {
      const t0 = WAKE.first + i * WAKE.step;
      if (t < t0) return;
      const a = SPOT[i % 6]!, u = back(seg(t, t0, t0 + 240), 1.3), d = u * (1 + 0.16 * pull) * (1 - g), x = cx + Math.cos(a) * 116 * d * s, y = cy - 4 + Math.sin(a) * 116 * d * s + Math.sin(t * 0.008 + i * 1.3) * 3 * (1 - g);
      sheets(o, id);
      B.q(K.GLOW, x, y, 50, 50, 0, 0.6, 0.75 * (1 - g * 0.3), 0.4);
      if (t - t0 < 300 || g > 0) comet(B, (v) => { P.x = lerp(cx, x, v); P.y = lerp(cy, y, v); }, 1, g > 0 ? 0 : 0.25, 16, 0.6 * (g > 0 ? 1 : 1 - sst(150, 300, t - t0)), i * 3 + 1, t);
      spray(O, t - t0, cx + Math.cos(a) * 50 * s, cy + Math.sin(a) * 60 * s, 6, i * 5 + 11, 260, 260, 0.9);
      o.gem(id, x, y, lerp(30, 76, clamp(u)) * (1 - 0.25 * g), UP + Math.cos(a) * 0.35, 30 * clamp(u) * (1 - g), 0.7 * (1 - seg(t, t0, t0 + 200)) + 0.6 * g);
    });
    return;
  }
  const b = t - WAKE.slam, z = 1.08 * s, r = 170 + 90 * eOut(b / 300);
  sheets(o, to);
  U.q(K.GLOW, cx, cy, 205 * z, 215 * z, 0, 0.5, Math.exp(-b * 0.0042) * sst(1040, 700, b), 0.4);
  U.q(K.STAR, cx, cy, r * z, (r + 8) * z, 0.4, 0.95, 1.15 * Math.exp(-b * 0.0068), 0.3, 8);
  rim(U, c, 1, 21 * (1 - 0.4 * sst(300, 900, b)), 1 - sst(560, 1000, b), 5, t);
  O.q(K.GLOW, cx, cy, 96 * z, 108 * z, 0, 1, 0.95 * Math.exp(-b * 0.013), 0.4); // the white moment the picture changes under
  spray(O, b, cx, cy, 38, 9, 760, 520, 1.25);
  dust(O, b - 40, cx, cy, 30, 5, 165, 980);
}

/** What the Core's own card wears. */
export function shardPose(t: number): { s: number; y: number } {
  if (t < SHARD.land) return { s: 1 + 0.05 * eIO(seg(t, SHARD.climb, SHARD.land)), y: 0 };
  const b = t - SHARD.land, end = 1 - sst(480, 640, b);
  return { s: 1 + 0.11 * Math.exp(-b * 0.0095) * Math.cos(b * 0.017) * end, y: -hop(b, 6) * end };
}
export function stirPose(t: number): { s: number; y: number } {
  if (t < STIR.beat) return { s: 1 - 0.035 * sst(0, STIR.beat, t), y: 0 };
  const b = t - STIR.beat;
  return { s: 1 + (0.09 * Math.sin(Math.min(Math.PI, b * 0.0125)) - 0.035 * Math.exp(-b * 0.03)) * (1 - sst(500, 640, b)), y: 0 };
}
export function wakePose(t: number, n: number): { s: number; y: number } {
  if (t < WAKE.slam) {
    let out = 0;
    for (let i = 0; i < n; i++) out += Math.exp(-(((t - WAKE.first - i * WAKE.step - 40) / 55) ** 2));
    return { s: 1 + 0.05 * out - 0.06 * sst(620, 755, t) * (1 - seg(t, WAKE.rush, WAKE.slam)), y: 0 };
  }
  const b = t - WAKE.slam;
  return { s: 1 + 0.13 * Math.exp(-b * 0.0085) * Math.cos(b * 0.016) * (1 - sst(700, 1000, b)), y: 0 };
}
