/**
 * SPINETAIL'S SPIN WHIP, what it looks like (R-SPINETAIL-WHIP-01). Ported line for line from Mike's approved concept (2026-12-22):
 * change nothing here without him. Pure functions of `t` (ms at 1x from the Shout). Everything but the bone spines is soft light:
 * wisps, mist and glows, no hard line, ring or spark, and nothing darkens the board.
 *
 * `under` lies on the table beneath the cards (the fan each side, the thin healing rim); `over` crosses them (his tail's sweep, the
 * needles and their short trails, the light where they stick) and is cut out round every Attack and Health by whoever draws it.
 */
import { carry } from '../cardCarry';
import { clamp, edge, eOut, glow, halo, lerp, motes, type Node, PI, RX, spread, SPREAD, sst, TAU, wisps } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';
import { dice as R, type NeedlePlan, WHIP, WHIP_SELF_BURST, WHIP_SPUN, whipNeedle, whipRelease } from './whipTiming';

/** The colour sets of `WHIP_FUEL`: fel green for the whip, Beast green for the healing. */
export const FEL_SET = 0, BEAST_SET = 1;

/** Where the bone spines are drawn (`whipFx.ts`): `x`, `y` is the tip. `lift`: it flies, and throws a shadow. */
export interface Spines {
  over: (x: number, y: number, rot: number, len: number, alpha: number, flash?: number, lift?: number) => void;
  under: (x: number, y: number, rot: number, len: number, alpha: number) => void;
}
export interface WhipNeedle extends NeedlePlan { c: Node; i: number }
export interface WhipScene {
  S: Node; /** His allies, left to right. */ T: Node[]; fed: boolean[]; needles: WhipNeedle[]; /** The sides that have an ally. */ sides: number[];
  /** Per ally: its first needle is in, and its spines burst. */ hit: number[]; burst: number[]; /** The last burst of all, his own included. */ last: number;
}
/** `fed`: which allies get the +1/+1 (one that falls to the hit does not). */
export function buildScene(S: Node, T: Node[], fed: boolean[] = T.map(() => true)): WhipScene {
  const needles: WhipNeedle[] = [], hit: number[] = [], burst: number[] = [];
  T.forEach((c, j) => {
    let first = Infinity, last = 0;
    for (let i = 0; i < WHIP.n; i++) {
      const n = whipNeedle(c.x - S.x, i);
      needles.push({ ...n, c, i });
      first = Math.min(first, n.t1); last = Math.max(last, n.t1);
    }
    hit[j] = first; burst[j] = last + WHIP.hold;
  });
  return { S, T, fed, needles, sides: [-1, 1].filter((d) => T.some((c) => (c.x < S.x ? -1 : 1) === d)), hit, burst, last: Math.max(WHIP_SELF_BURST, ...burst) };
}

/** Where the tip of his tail is, as an angle round him. */
const tip = (t: number): number => PI / 2 + 2 * TAU * clamp((t - WHIP.go) / WHIP.dur);
/** A soft curling ribbon of mist through the pen's points. */
const mist = (e: Pen, t: number, heat: number, al: number, sd: number): void => e.rib(K.WISP, heat, al, 0.18, sd, 2.2, t * 0.0014, 1, 1);
const eg = (e: Pen, x: number, y: number, rx: number, ry: number, rot: number, heat: number, al: number, ad: number): void => e.q(K.GLOW, x, y, rx, ry, rot, heat, al, ad);
/** A small aura that leaves the rim and thins out at once: it hugs the card. */
function rimAura(e: Pen, b: number, c: Node, far: number, ms: number, al: number, heat: number, i: number): void {
  if (b < 0 || b > ms) return;
  const v = b / ms, k = c.k * 1.7;
  e.q(K.AURA, c.x, c.y, RX * k, 108 * k, 0, heat, 0.66 * al * sst(0, 0.14, v) * (1 - sst(0.32, 1, v)), 0.45, 0.13 + i * 0.21, lerp(-0.04, far * SPREAD, eOut(v)), 0.6 * sst(0.3, 1, v), b * 0.004);
}
/** The spines burst into healing: a soft glow under the card, a thin rim, a few curling wisps and rising motes. */
function gain(e: Pen, b: number, c: Node, i: number, lite: boolean): void {
  if (b < 0 || b > 900) return;
  e.set = BEAST_SET;
  e.on(c);
  halo(e, c, lerp(0.84, 0.95, eOut(clamp(b / 460))), 0.55, 0.5 * Math.exp(-b * 0.0045));
  rimAura(e, b, c, 0.03, 360, 0.4, 0.55, i);
  rimAura(e, b - 90, c, 0, 300, 0.2, 0.6, i + 3);
  if (lite) return;
  wisps(e, b, c, 5, 60 + i, 0.2, 480, 12, 0.55);
  motes(e, b, c, 6, 30 + i * 3, 22, 640, 1);
}

export function drawUnder(e: Pen, sp: Spines, t: number, X: WhipScene, lite: boolean): void {
  if (t < 0) return;
  const { S } = X, go = WHIP.go;
  e.set = FEL_SET;
  e.on(S);
  halo(e, S, 1.5, 0.5, 0.38 * sst(20, go, t) * (1 - sst(WHIP_SPUN, WHIP_SPUN + 240, t)));
  for (const d of X.sides) {
    const b = t - whipRelease(d), base = d > 0 ? 0 : PI, side = d > 0 ? 2 : 5;
    if (b < 0 || b > 420) continue;
    // the fan: soft mist rolling out, a few drifting motes, and loose spines scattering across the table
    for (let w = 0; w < 2; w++) {
      const q = b - w * 60, ms = 420 + w * 60;
      if (q < 0 || q > ms) continue;
      const u = q / ms, r = spread(lerp(1.1, 2.1 + 0.4 * w, eOut(u)));
      e.start();
      for (let j = 0; j <= 18; j++) { const v = j / 18, P = edge(S, base + (v - 0.5) * 2 * WHIP.cone * 1.1, r); e.pt(P[0], P[1], (30 - 8 * w) * Math.sin(PI * v) ** 0.7 * (1 + u) + 1, v); }
      mist(e, t, 0.55, 0.36 * (1 - u) * (1 - u), w + side);
    }
    for (let i = 0; i < WHIP.lines; i++) {
      const a = base + ((i + 0.5) / WHIP.lines - 0.5) * 2 * WHIP.cone * 1.15, L = 380 + 200 * R(i, 6), p = b / L;
      if (p >= 1) continue;
      const r0 = RX + (40 + 60 * R(i, 7)), r1 = r0 + (170 + 200 * R(i, 8)) * SPREAD * eOut(p), cu = (R(i, 9) - 0.5) * 0.5;
      e.start();
      for (let j = 0; j <= 10; j++) { const v = j / 10, r = lerp(Math.max(r0, r1 - 150), r1, v), aa = a + cu * v * p; e.pt(S.x + Math.cos(aa) * r, S.y + Math.sin(aa) * r * 1.05, (9 + 7 * R(i, 10)) * Math.sin(PI * (0.05 + 0.9 * v)), v); }
      mist(e, t, 0.6, 0.36 * (1 - p) * sst(0, 0.15, p), i * 0.37);
    }
    if (!lite) for (let i = 0; i < 5; i++) {
      const L = 420 + 260 * R(i, 21), p = (b - 30 * R(i, 22)) / L;
      if (p <= 0 || p >= 1) continue;
      const a = base + (R(i, 23) - 0.5) * 2 * WHIP.cone * 1.2, r = RX * 1.2 + (90 + 260 * R(i, 24)) * SPREAD * eOut(p), s = (2.2 + 2.2 * R(i, 25)) * (1 - p * 0.5), x = S.x + Math.cos(a) * r, y = S.y + Math.sin(a) * r * 1.05;
      glow(e, x, y, s * 3.4, 0.55, 0.5 * (1 - p), 1); glow(e, x, y, s * 1.3, 0.95, sst(1, 0.5, p), 0.5);
    }
    for (let i = 0; i < WHIP.spl; i++) {
      const a = base + ((i + 0.5 * R(i, 11)) / WHIP.spl - 0.5) * 2 * WHIP.cone * 1.1, L = 210 + 120 * R(i, 12), p = b / L;
      if (p >= 1) continue;
      const r0 = RX + (120 + 260 * R(i, 13)) * SPREAD * eOut(p), at = carry(S, S.x + Math.cos(a) * r0, S.y + Math.sin(a) * r0 * 1.05);
      sp.under(at.x, at.y, a, WHIP.size * (0.34 + 0.2 * R(i, 14)), 1 - p * p * p);
    }
  }
  X.T.forEach((c, j) => { // a faint light under an ally as its first needle goes in
    const b = t - X.hit[j]!;
    if (b >= 0 && b < 520) { e.set = FEL_SET; e.on(c); halo(e, c, lerp(1.05, 1.2, eOut(clamp(b / 300))), 0.5, 0.2 * Math.exp(-b * 0.008)); }
  });
  X.T.forEach((c, j) => { if (X.fed[j]) gain(e, t - X.burst[j]!, c, j, lite); });
  gain(e, t - WHIP_SELF_BURST, S, X.T.length, lite);
}

export function drawOver(e: Pen, sp: Spines, t: number, X: WhipScene, lite: boolean): void {
  if (t < 0) return;
  const { S } = X, go = WHIP.go;
  e.set = FEL_SET;
  // the whip itself: his spined tail, a streak of soft light sweeping round him with small spines riding in it
  if (t > go - 10 && t < WHIP_SPUN + 90) {
    const h = tip(t), h0 = tip(t - 52), f = 1 - sst(WHIP_SPUN, WHIP_SPUN + 90, t);
    if (Math.abs(h - h0) > 0.04) {
      e.on(S);
      for (const [w, ht, al] of [[40, 0.5, 0.48], [18, 0.8, 0.42]] as const) {
        e.start();
        for (let j = 0; j <= 20; j++) { const v = j / 20, P = edge(S, lerp(h0, h, v), spread(lerp(1.25, 1.5, v))); e.pt(P[0], P[1], w * v ** 0.8 * (1 - v ** 6) + 1, v); }
        mist(e, t, ht, al * f, 0.3);
      }
      const far = spread(1.5), Hp = edge(S, h, far);
      glow(e, Hp[0], Hp[1], 46, 0.6, 0.5 * f, 0.9);
      const ah = h - 0.5;
      for (let j = 0; j < 7; j++) {
        const a = lerp(h0, ah, 0.25 + (0.75 * j) / 6), P = edge(S, a, far), at = carry(S, P[0] + Math.cos(a) * WHIP.size * 0.42, P[1] + Math.sin(a) * WHIP.size * 0.42);
        sp.over(at.x, at.y, a, WHIP.size * 0.5, f * (0.4 + (0.6 * j) / 6));
      }
    }
  }
  for (const n of X.needles) {
    const j = X.T.indexOf(n.c), burst = X.burst[j]!, p = (t - n.t0) / (n.t1 - n.t0);
    if (p <= 0 || t > burst + 60) continue;
    // each end stays on its own card: it leaves his rim and lands in the middle of the ally
    const A0 = edge(S, n.a, 1.02), A = carry(S, A0[0], A0[1]), ax = A.x, ay = A.y, B = carry(n.c, n.c.x + n.jx, n.c.y + n.jy), bx = B.x, by = B.y;
    const len = Math.hypot(bx - ax, by - ay) || 1, ca = (bx - ax) / len, sa = (by - ay) / len, ang = Math.atan2(sa, ca), u = clamp(p), hx = ax + ca * len * u, hy = ay + sa * len * u;
    e.set = FEL_SET;
    e.buf.free();
    if (t < n.t1 + 340) {
      // a short soft wisp behind it (about one needle length) that thins to nothing
      const f2 = 1 - sst(n.t1 + 20, n.t1 + 190, t), T2 = Math.min(len * u, n.size * WHIP.trail);
      if (T2 > 12 && f2 > 0) for (const [w, ht, al, wv] of [[n.size * 0.17, 0.5, 0.4, 1], [n.size * 0.08, 0.82, 0.55, 0.5]] as const) {
        e.start();
        for (let q = 0; q <= 14; q++) {
          const v = q / 14, back = lerp(T2, p < 1 ? n.size * 0.5 : 0, v), dr = (1 - v) * wv * (9 + 0.05 * Math.max(0, t - n.t0)) * Math.sin(v * 5 + n.i * 2 + t * 0.006);
          e.pt(hx - ca * back - sa * dr, hy - sa * back + ca * dr, w * v ** 1.5 * (1 - 0.45 * v ** 6) + 0.3, v);
        }
        mist(e, t, ht, al * f2, n.i * 0.31);
      }
      if (p < 1) eg(e, hx - ca * n.size * 0.5, hy - sa * n.size * 0.5, n.size * 0.42, n.size * 0.2, ang, 0.55, 0.5, 0.9);
      if (!lite) for (let k = 0; k < 3; k++) {
        const v = (k + 0.6) / 3.4;
        if (v > u - 0.05) continue;
        const bb = t - (n.t0 + (n.t1 - n.t0) * v), g = 1 - bb / (300 + 200 * R(k, n.i + 9));
        if (g <= 0) continue;
        const x = ax + ca * len * v + (R(k, n.i + 2) - 0.5) * 26, y = ay + sa * len * v + (R(k, n.i + 4) - 0.5) * 26 - bb * 0.02, sz = 2 + 2 * R(k, n.i);
        glow(e, x, y, sz * 3.4 * g, 0.55, 0.5 * g, 1); glow(e, x, y, sz * g, 0.95, g, 0.5);
      }
      if (p < 1) sp.over(hx, hy, ang, n.size, 1, 0, 0.4);
    }
    // it drives into the middle of the card and stays, quivering, until it melts into the buff
    const b = t - n.t1;
    if (b < 0) continue;
    if (b <= 420) { // the soft light where it goes in
      glow(e, bx, by, 52 * (1 + b / 170), 0.6, 0.75 * Math.exp(-b * 0.011), 0.85); glow(e, bx, by, 18, 0.95, Math.exp(-b * 0.03), 0.5);
      if (!lite) for (let i = 0; i < 5; i++) {
        const L = 300 + 160 * R(i, n.i + 3), q = b / L;
        if (q >= 1) continue;
        const g = R(i, n.i + 4) * TAU, r = (20 + 58 * R(i, n.i + 5)) * eOut(q), s = (2.4 + 2 * R(i, n.i + 6)) * (1 - q * 0.5);
        glow(e, bx + Math.cos(g) * r, by + Math.sin(g) * r, s * 3.2, 0.6, 0.55 * (1 - q), 1); glow(e, bx + Math.cos(g) * r, by + Math.sin(g) * r, s, 0.95, 1 - q, 0.5);
      }
    }
    const g = t - burst, m = sst(-30, 40, g);
    if (m < 1) {
      const quiver = 0.13 * Math.exp(-b * 0.012) * Math.sin(b * 0.09), sk = 1 - 0.42 * sst(0, 45, b), kk = WHIP.kick * Math.exp(-b * 0.014) * Math.cos(b * 0.034);
      sp.over(bx + ca * (n.size * 0.1 + kk), by + sa * (n.size * 0.1 + kk), ang + quiver, n.size * sk, 1 - m, Math.max(0.9 * Math.exp(-b * 0.05), X.fed[j] ? 0.95 * sst(-140, -10, g) : 0), 0.12);
    }
    if (X.fed[j] && g > -140 && g < 0) { e.set = BEAST_SET; glow(e, bx, by, 30 * sst(-140, 0, g), 0.9, 0.8 * sst(-140, 0, g), 0.7); }
  }
}

// ───────────────────────────────────────────── how the cards move ─────────────────────────────────────────────
/** He coils back, spins twice and settles: his turn (radians) and size at `t`. */
export function spinPose(t: number): { rot: number; s: number } {
  const go = WHIP.go, b = t - WHIP_SPUN, u = clamp((t - go) / WHIP.dur), wind = -0.5 * eOut(clamp((t - 20) / (go - 30)));
  const eio = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2, set = b > 0 ? 0.2 * Math.exp(-b * 0.012) * Math.sin(b * 0.03) : 0;
  const bumpAt = clamp((t - (go - 10)) / (WHIP_SPUN + 90 - (go - 10)));
  return { rot: wind * (1 - u) + 2 * TAU * eio * 0.35 + 2 * TAU * u * 0.65 + set, s: 1 - 0.07 * sst(20, go, t) * (1 - sst(go, go + 40, t)) + 0.16 * Math.sin(PI * bumpAt) };
}
/** How long his own move lasts. */
export const SPIN_MS = WHIP_SPUN + 360;
/** His Attack and Health are out of sight while he spins (0..1). */
export const spinNumbers = (t: number): number => 1 - sst(WHIP.go - 30, WHIP.go, t) * (1 - sst(WHIP_SPUN, WHIP_SPUN + 60, t));
/** An ally's jolt along each needle that sticks in it, `b` ms after its first: px along x and y, and a small lean. `at`: each needle's
 *  landing from the first (ms) and its direction. */
export function joltPose(b: number, at: readonly { ms: number; ca: number; sa: number; d: number }[]): { x: number; y: number; rot: number } {
  let x = 0, y = 0, rot = 0;
  for (const n of at) {
    const q = b - n.ms;
    if (q < 0 || q > 380) continue;
    const kk = WHIP.kick * Math.exp(-q * 0.014) * Math.cos(q * 0.034);
    x += n.ca * kk; y += n.sa * kk; rot += n.d * 0.02 * Math.exp(-q * 0.014) * Math.sin(q * 0.05);
  }
  return { x, y, rot };
}
export const JOLT_MS = 380;
/** The small swell as the number goes up. */
export const swellPose = (b: number): number => (b < 0 || b > 260 ? 1 : 1 + 0.09 * Math.sin(PI * (b / 260)));
export const SWELL_MS = 260;
/** The light on an ally's card: a short red flinch `b` ms after a needle lands, and the bloom from its middle `g` ms after the burst. */
export const flinch = (b: number): number => (b < 0 ? 0 : 0.22 * Math.exp(-b * 0.02));
export const selfFlinch = (b: number): number => (b < 0 ? 0 : 0.3 * Math.exp(-b * 0.014));
export function bloom(g: number): { near: number; nearA: number; wide: number; wideA: number } | null {
  if (g < 0 || g > 520) return null;
  return { near: 60 * (1 + g / 200), nearA: Math.exp(-g * 0.02), wide: RX * (0.5 + eOut(clamp(g / 300))), wideA: 0.6 * Math.exp(-g * 0.0085) };
}
