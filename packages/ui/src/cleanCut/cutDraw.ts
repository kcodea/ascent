/**
 * THE CLEAN CUT, the picture (R-BRAKKA-CUT-01, owner-picked concept 2026-12-19): where every card is and what is drawn, as pure
 * functions of `t` (ms at 1x from the start of the attack), in CONCEPT PIXELS: a minion's frame is `CARD_W` wide. `cutFx.ts`
 * scales it to the real cards.
 *
 * The minions lie flat and are seen from straight above, so rings are the card's own oval and leave its rim. Gold only, and
 * never darker than the table: no smoke, no shade, and the dust is pale sand (R-FX-NO-DARKEN-01).
 */
import { type FireBuf, type Fuel, glslColour, HOLY_GOLD, K, R } from '../felFire/fireMesh';
import { PIC_H, PIC_W } from '../shardStream/shardDraw';
import { CUT } from './cutPlan';

const RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const bump = (t: number, a: number, b: number): number => Math.sin(PI * seg(t, a, b));
const jolt = (b: number, a: number): number => (b < 0 ? 0 : a * Math.exp(-b * 0.011) * Math.cos(b * 0.05));

// ───────────────────────────────────────────── the light ─────────────────────────────────────────────
const SAND = ['#3b200c', '#8c5a26', '#d39a4c', '#f3d596', '#fff6dc'].map(glslColour);
/** This effect's three shapes. 11 is a picture: a ring with light streaming in behind it (p = line, trail, turn), or with
 *  p.y below 0 a puff of pale sand (p.x wears it away). 12 is a thin strand of light with light running along it. */
const SHAPES = /* glsl */ `
  else if (k == 11 && p.y < 0.) { float n = N(uv * .22 + s + vec2(0., p.z)).r, v = (1. - d) + (n - .5) * 1.1 - p.x, m = N(uv * .22 + s + vec2(.03, .04 + p.z)).r;
    a = smoothstep(0., .55, v) * smoothstep(1., .75, d); float q = clamp(h + .9 * (n - m) - .16 * (uv.x + uv.y) + .10 * (1. - d), .5, 1.) * 4.;
    c = mix(mix(mix(${SAND[1]}, ${SAND[2]}, smoothstep(1., 2., q)), ${SAND[3]}, smoothstep(2., 3., q)), ${SAND[4]}, smoothstep(3., 4., q)); }
  else if (k == 11) { float an = atan(uv.y, uv.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - p.z + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - p.z * 2.)).r * .4;
    float q = d + (N(vec2(an * 2. + s.x, .3 + p.z)).r - .5) * .035, l = exp(-pow((q - .9) / p.x, 2.)) * (.62 + .5 * st), l2 = exp(-pow((q - .9) / (p.x * 3.6), 2.));
    float tr = pow(clamp((q - (.9 - p.y * 1.5)) / (p.y * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, q) * (.12 + 1.05 * smoothstep(.34, .70, st));
    a = clamp(l * .85 + l2 * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d); c = ramp(clamp(h * .60 + .40 * l - .16 * (1. - tr) * (1. - l), 0., 1.)); }
  else if (k == 12) { float y = abs(uv.y), n = N(vec2(uv.x * p.y - p.z, seed * .37)).r, run = .55 + .75 * smoothstep(.45, .75, n), core = exp(-y * y * 26.);
    a = min(1., (core + exp(-y * y * 4.5) * smoothstep(1., .6, y) * .42) * run); c = ramp(h * .55 + .45 * core * run); }`;
/** Dwarf gold. */
export const CUT_GOLD: Fuel = { ramp: HOLY_GOLD.ramp, dark: HOLY_GOLD.dark, own: SHAPES };
const RING = 11, STRAND = 12;

// ───────────────────────────────────────────── the swing ─────────────────────────────────────────────
export interface Pt { x: number; y: number }
/** Where everyone is. `u`: 1 when Brakka strikes up the table, -1 when it strikes down it. `cuts` are left to right. */
export interface CutScene { S: Pt; C: Pt; u: 1 | -1; /** Every minion the line crosses. */ row: readonly Pt[] }
/** The cut's slant, in radians. */
export const slant = (u: number): number => -0.16 * u;

interface Path { x: number; y: number; /** 0..1: how far back it has coiled. */ w: number; tremble: number }
/** How close Brakka runs to the one in the middle, and where it stops after the bump (centre to centre). */
const TOUCH = 158, SETTLE = 17;
/** Brakka's path: coil away, kick off, run straight into the one in the middle, gathering speed all the way, stop, walk home. One
 *  smooth line with no step back or sideways at the kick: a jump there reads as a warp (owner 2026-12-19). */
export function brakkaPath(t: number, sc: CutScene): Path {
  const dx = sc.C.x - sc.S.x, dy = sc.C.y - sc.S.y, far = Math.abs(dy), way = dy < 0 ? -1 : 1;
  const w = eOut(seg(t, 0, 230)) * (1 - eIn(seg(t, CUT.hold, CUT.kick + 70))), tremble = sst(150, 270, t) * (1 - sst(290, 305, t));
  const g = seg(t, CUT.kick - 5, CUT.bump + 5), q = g ** 1.55;
  const on = g > 0 ? 1 - eIO(seg(t, CUT.home, CUT.homeBy)) : 0, sl = eOut(seg(t, CUT.bump + 5, CUT.bump + 140));
  const reach = Math.max(far * 0.3, far - TOUCH), run = lerp(q, Math.sin((PI / 2) * g), 0.25);
  return {
    x: dx * q * on - 74 * w + 2.2 * tremble * Math.sin(t * 0.55),
    y: way * ((reach * run - SETTLE * sl) * on - Math.min(46, far * 0.13) * w),
    w, tremble,
  };
}
export interface CardPose { x: number; y: number; rot: number; s: number; flash: number }
/** Brakka's own card: its path, the tip back and into the rush, and how hot it glows. At rest from `CUT.free` on. */
export function brakkaPose(t: number, sc: CutScene): CardPose {
  const p = brakkaPath(t, sc), go = bump(t, CUT.kick - 5, CUT.bump + 25), brake = sst(CUT.bump + 5, CUT.bump + 40, t) * (1 - sst(CUT.open + 40, CUT.open + 260, t)), r = t - CUT.open;
  const shiver = r > 0 ? 0.02 * Math.exp(-r * 0.01) * Math.sin(r * 0.05) + jolt(t - CUT.homeBy, 0.02) * (1 - sst(CUT.free - 100, CUT.free, t)) : 0;
  return {
    x: p.x, y: p.y, s: 1 + 0.10 * p.w + 0.07 * go, rot: sc.u * (-0.17 * p.w + 0.20 * go - 0.06 * brake) + shiver,
    flash: 0.30 * p.tremble + 0.22 * go,
  };
}

/** How long a struck card moves before the cut opens. */
export const BUMP_MS = 160;
/** The one in the middle takes Brakka's weight. `b`: ms since the bump. */
export function middlePose(b: number, u: number): CardPose {
  if (b < 0 || b > BUMP_MS) return REST;
  const k = 1 - sst(100, BUMP_MS, b);
  return { x: 0, y: -u * 26 * Math.exp(-b * 0.014) * k, s: 1 - 0.07 * Math.exp(-b * 0.02) * k, rot: 0, flash: 0.45 * Math.exp(-b * 0.02) };
}
/** The ones beside it only feel the air. `b`: ms since the line went through them. */
export function besidePose(b: number): CardPose {
  if (b < 0 || b > BUMP_MS) return REST;
  const k = 1 - sst(100, BUMP_MS, b);
  return { x: jolt(b, 5) * k, y: 0, s: 1, rot: jolt(b, 0.012) * k, flash: 0 };
}
const REST: CardPose = { x: 0, y: 0, rot: 0, s: 1, flash: 0 };
export const SHUT_MS = 290;
/** The halves meet again. `b`: ms since. */
export function shutPose(b: number): CardPose {
  if (b < 0 || b > SHUT_MS) return REST;
  return { x: 0, y: 0, rot: 0, s: 1 - 0.11 * Math.exp(-b * 0.0115) * Math.cos(b * 0.021) * (1 - sst(200, SHUT_MS, b)), flash: 0.5 * Math.exp(-b * 0.02) };
}

/** One half of a cut card, from the card's centre. `side`: 1 the lower half, -1 the upper. */
export interface HalfPose { x: number; y: number; rot: number; s: number; alpha: number; flash: number; edge: number }
/** The halves slide apart along the cut and hover. A survivor's close again; a dying one's never do: `gone` (0..1) is how far its
 *  death has got, and they sink and fade on from where they hang. */
export function halfPose(t: number, side: 1 | -1, u: number, gone: number | null): HalfPose {
  const a = slant(u), open = eOut(seg(t, CUT.open, CUT.openBy)), sl = gone === null ? open * (1 - eIn(seg(t, CUT.close, CUT.shut))) : open;
  const hv = sl * Math.sin((t - CUT.openBy) * 0.011), g = gone ?? 0, d = 64 * sl + 3 * hv + 30 * eOut(g), s = 1 - 0.3 * g * g;
  const flash = 0.55 * Math.exp(-(t - CUT.open) * 0.03), edge = 0.7 * sl * (1 - g), alpha = 1 - sst(0.1, 1, g);
  return side > 0
    ? { x: -Math.cos(a) * d * 0.5, y: -Math.sin(a) * d * 0.5 + 15 * sl - 2 * hv + 12 * g, rot: -0.025 * sl - 0.05 * g, s, alpha, flash, edge }
    : { x: Math.cos(a) * d * 0.8, y: Math.sin(a) * d * 0.8 - 20 * sl + 2.5 * hv + 6 * g, rot: 0.035 * sl + 0.07 * g, s, alpha, flash, edge };
}

/** The whole board's jolt, in concept px: one when Brakka kicks off, a bigger one when the cards let go. */
const shake = (b: number, a: number, sd: number): Pt =>
  (b < 0 || b > SHAKE_MS ? { x: 0, y: 0 } : { x: a * Math.exp(-b * 0.011) * Math.sin(b * 0.083 + sd), y: a * Math.exp(-b * 0.011) * Math.cos(b * 0.067 + sd * 2) });
export const SHAKE_MS = 420;
export const kickShake = (b: number): Pt => shake(b, 5, 2);
export const openShake = (b: number): Pt => shake(b, 10, 0);
/** The view leaning in while Brakka coils: how much further from the middle of the table everything sits. */
export const lean = (t: number): number => 0.016 * eIO(seg(t, 60, 280)) * (1 - eOut(seg(t, CUT.open, CUT.open + 200)));

/** Brakka's gold copies left along the rush: when each was left, and how it looks `b` ms later. */
export const GHOSTS = 7;
export const ghostAt = (k: number): number => CUT.kick + 12 + (k * (CUT.bump - CUT.kick)) / 6.7;
export function ghostPose(k: number, t: number, sc: CutScene): HalfPose | null {
  const m = ghostAt(k), b = t - m;
  if (b < 0 || b > 210) return null;
  const p = brakkaPath(m, sc), v = 1 - b / 210;
  return { x: sc.S.x + p.x, y: sc.S.y + p.y, rot: sc.u * 0.18 * bump(m, CUT.kick - 5, CUT.bump + 25), s: 1.04 + 0.05 * (1 - v), alpha: 0.62 * v * v, flash: 0, edge: 0.02 + 0.09 * (1 - v) };
}
export { PIC_H, PIC_W };

// ───────────────────────────────────────────── drawing ─────────────────────────────────────────────
const glow = (b: FireBuf, x: number, y: number, w: number, h: number, heat: number, al: number, add: number, rot = 0): void => b.q(K.GLOW, x, y, w, h, rot, heat, al, add);
const halo = (b: FireBuf, c: Pt, r: number, heat: number, al: number): void => glow(b, c.x, c.y, RX * r * 1.25, RY * r * 1.25, heat, al, 0.6);
/** A ring in the card's own oval, leaving its rim. */
function ring(buf: FireBuf, b: number, c: Pt, far: number, ms: number, al: number): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.9, far, u) * 1.11;
  buf.q(RING, c.x, c.y, RX * r, RY * r, 0, 0.7, al * (1 - sst(0.35, 1, b / ms)), 0.4, 0.1, lerp(0.075, 0.03, u), 0.3, b * 0.0002);
}
/** Pale sand kicked out from a card's rim toward `dir`. */
function dust(buf: FireBuf, b: number, c: Pt, n: number, sd: number, far: number, size: number, al: number, dir: number, cone: number): void {
  if (b < 0 || b > 580) return;
  for (let z = 0; z < n; z++) {
    const p = b / (520 * (0.6 + 0.5 * R(z, sd)));
    if (p >= 1) continue;
    const a = dir + (((z + 0.5 * R(z, sd + 1)) / n) * 2 - 1) * cone, r = 0.95 + far * eOut(p) * (0.5 + 0.6 * R(z, sd + 2)), s = size * 0.8 * (0.5 + 0.8 * eOut(p));
    buf.q(RING, c.x + Math.cos(a) * RX * r, c.y + Math.sin(a) * RY * r, s, s, 0, 0.72, al * 0.95 * (1 - p), 0.12, z + sd, 0.1 + p * 0.7, -1, 0);
  }
}
const pts = new Float32Array(4 * 41);
const put = (i: number, x: number, y: number, w: number, v: number): void => { pts[i * 4] = x; pts[i * 4 + 1] = y; pts[i * 4 + 2] = w; pts[i * 4 + 3] = v; };

/** Everything on the table, under the cards: the coil's gold, the kick, the rush, the bump. */
export function drawUnder(buf: FireBuf, t: number, sc: CutScene): void {
  const { S, C, u } = sc;
  if (t < 320) {
    const p = brakkaPath(t, sc), x = S.x + p.x, y = S.y + p.y, al = sst(40, 180, t) * (1 - sst(290, 320, t));
    halo(buf, { x, y }, 1.35 + 0.35 * al, 0.4, 0.75 * al);
    for (let z = 0; z < 20; z++) { // gold drawn in from all round
      const s = 40 + R(z, 41) * 112, g = seg(t, s, s + 250 * (0.45 + 0.1 * R(z, 44)));
      if (g <= 0 || g >= 1) continue;
      const an = R(z, 42) * TAU + 0.6 * g, r = lerp(250 * (0.6 + 0.6 * R(z, 43)), 10, eIn(g));
      buf.q(K.SPARK, x + Math.cos(an) * r, y + Math.sin(an) * r, 8 + 30 * g, 3.2, an + PI, 0.5 + 0.5 * g, sst(0, 0.25, g), 0.4, z);
    }
  }
  const k = t - CUT.kick, e = t - CUT.bump;
  ring(buf, k, { x: S.x - 50, y: S.y + u * 18 }, 1.55, 300, 0.9);
  dust(buf, k, { x: S.x - 66, y: S.y + u * 34 }, 15, 23, 1.35, 60, 0.5, u * PI * 0.62, 0.8);
  if (e > 0) {
    const p = brakkaPath(Math.min(t, CUT.bump + 30), sc);
    dust(buf, e, { x: S.x + p.x, y: S.y + p.y + u * 30 }, 11, 63, 1.15, 50, 0.42, u > 0 ? 0.25 : -0.25, 0.7);
    ring(buf, e, C, 1.45, 300, 0.9);
    if (e < 420) halo(buf, C, 1.7, 0.45, 0.7 * Math.exp(-e * 0.01));
  }
  if (t > CUT.kick - 4 && t < CUT.open + 80) { // five streaks of air along the path
    const head = Math.min(t, CUT.bump + 25), fade = 1 - sst(CUT.bump + 25, CUT.open + 60, t), from = Math.max(CUT.kick - 2, head - 130);
    for (let j = -2; j <= 2; j++) {
      for (let i = 0; i <= 26; i++) {
        const v = i / 26, p = brakkaPath(lerp(from, head, v), sc);
        put(i, S.x + p.x + j * 13, S.y + p.y + j * 33 + 6 * Math.sin(v * 5 + j * 2), (j ? 9 : 22) * v ** 0.7 + 0.5, v);
      }
      buf.ribbon(STRAND, pts, 27, j ? 0.75 : 0.6, (j ? 0.8 : 0.55) * fade, 0.6, 0.2 * j + 0.5, 0.35, 0);
    }
  }
}

/** How far past the middle of the last card the line runs: just clear of its frame, short of the next card along. */
const OVER = 110;
/** The line: one thin stroke of gold across the row, a held breath, a glint back along it. */
export function drawLine(buf: FireBuf, t: number, sc: CutScene): void {
  const al = sst(CUT.lineFrom - 2, CUT.lineFrom + 10, t) * (1 - sst(CUT.open + 40, CUT.open + 200, t)), a = sc.row[0], z = sc.row[sc.row.length - 1];
  if (al <= 0 || !a || !z) return;
  const raw = seg(t, CUT.lineFrom, CUT.lineTo), cut = eIO(raw) * 0.35 + raw * 0.65, x0 = a.x - OVER, x1 = z.x + OVER, hum = 0.8 + 0.2 * Math.sin(t * 0.06);
  const wide = t < CUT.open ? 3.4 * hum + 8 * Math.exp(-Math.max(0, t - CUT.lineTo + 10) * 0.03) * sst(CUT.lineFrom, CUT.lineTo - 10, t) : 5 + 22 * Math.exp(-(t - CUT.open) * 0.02);
  const arc = (v: number): number => lerp(a.y, z.y, v) - Math.sin(PI * v) * 10 * sc.u;
  for (let i = 0; i <= 40; i++) {
    const v = (i / 40) * cut;
    put(i, lerp(x0, x1, v), arc(v), wide * Math.sin(PI * clamp(v * 0.98 + 0.01)) ** 0.35 + 0.5, v);
  }
  buf.ribbon(STRAND, pts, 41, 1.1, al, 0.5, 0, 0.01, 0);
  if (t < CUT.lineTo + 55) {
    const x = lerp(x0, x1, cut), y = arc(cut);
    buf.q(K.SPARK, x, y, 100, 9, 0, 1, 1 - sst(CUT.lineTo - 15, CUT.lineTo + 25, t), 0.4);
    glow(buf, x, y, 60, 60, 0.9, 0.8 * (1 - sst(CUT.lineTo - 3, CUT.lineTo + 55, t)), 0.5);
  }
  const g = seg(t, CUT.lineTo + 55, CUT.open);
  if (g > 0 && g < 1) buf.q(K.SPARK, lerp(x1 - 40, x0 + 40, eIO(g)), lerp(a.y, z.y, 0.5) - Math.sin(PI * g) * 10 * sc.u, 110, 6, 0, 1, 0.9 * Math.sin(PI * g), 0.4);
}

/** The light out of one card's cut, over it, and its rings under it. `gone`: see `halfPose`. `s`: how much of its own size is left. */
export function drawOpen(under: FireBuf, over: FireBuf, t: number, c: Pt, i: number, u: number, gone: number | null): void {
  const b = t - CUT.open;
  if (b < 0) return;
  const a = slant(u), out = gone === null ? 1 - sst(CUT.close, CUT.shut, t) : 1 - sst(0, 0.7, gone);
  if (gone !== null || t < CUT.shut + 60) {
    const w = Math.max(Math.exp(-b * 0.014), 0.75 * out * (0.9 + 0.1 * Math.sin(t * 0.03))) * (gone === null ? 1 : out);
    glow(over, c.x, c.y, 150, 34 * w + 6, 0.85, 0.95 * w, 0.5, a);
    over.q(K.SPARK, c.x, c.y, 170 * (1 - 0.3 * Math.min(1, b / 300)), 7 * w + 1, a, 1, w, 0.4);
  }
  for (const q of [-1, 1]) { // sparks out of both ends of the cut
    const x = c.x + q * 62 * Math.cos(a), y = c.y + q * 62 * Math.sin(a), sd = 20 + i * 4 + q, dir = a + (q < 0 ? PI : 0);
    for (let k = 0; k < 9; k++) {
      const p = b / (300 * (0.4 + 0.75 * R(k, sd)));
      if (p >= 1) continue;
      const an = dir + (R(k, sd + 1) + R(k, sd + 6) - 1) * 0.5, s = 1000 * (0.25 + 0.95 * R(k, sd + 2)), f = (1 - Math.exp(-b * 0.0065)) / 6.5;
      const z = (2 + 2.6 * R(k, sd + 3)) * (1 - p * 0.55), v = s * Math.exp(-b * 0.0065);
      over.q(K.SPARK, x + Math.cos(an) * s * f, y + Math.sin(an) * s * f, z * 2 + v * 0.034, z, an, 1 - p * 0.6, sst(1, 0.55, p), 0.3, k);
    }
  }
  halo(under, c, 1.9, 0.45, 0.8 * Math.exp(-b * 0.008));
  ring(under, b, c, 1.7, 320, 0.8);
  const r = t - CUT.shut;
  if (gone !== null || r < 0) return;
  ring(under, r, c, 1.4, 240, 0.7);
  for (let z = 0; z < 9; z++) { // a few sparks off the rim as it shuts
    const p = (r - 40 * R(z, 94 + i)) / (90 + 195 * R(z, 91 + i));
    if (p <= 0 || p >= 1) continue;
    const an = ((z + R(z, 90 + i) * 1.6) / 9) * TAU - PI, g = 0.35 + 0.9 * R(z, 92 + i), q = 1 + 0.6 * eOut(p) * g;
    under.q(K.SPARK, c.x + Math.cos(an) * RX * q, c.y + Math.sin(an) * RY * q, 52 * g * (1 - p) + 5, (1.6 + 2.4 * R(z, 95 + i)) * (1 - p * 0.5),
      Math.atan2(Math.sin(an) * RY, Math.cos(an) * RX), 1 - p * 0.45, sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
}
