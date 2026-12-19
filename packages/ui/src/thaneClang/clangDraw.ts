/**
 * LIEUTENANT THANE'S CLANG (R-THANE-CLANG-01, owner 2026-12-18): what his Rally looks like. His great sword lights up gold,
 * makes one swipe and slams point first into the table with a clang and sparks. The blow shakes the light loose: it rolls
 * down the row as a wave, flat on the table and under the cards, and strikes each ally it gives Attack to.
 *
 * This file is the picture alone, as a pure function of `t` (ms at 1x since the Rally): nothing here knows about the game,
 * the screen or the clock. Units: a card's frame is 190 wide. Angles turn clockwise, 0 to the right, 90 degrees straight down.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';

/** A card's frame width in this file's units. */
export const CLANG_CARD_W = 190;
/** `back`: the pull back before the swipe. `clang`: the blow. `gap`: from one pass to the next (a Gilded Thane makes two).
 *  `end`: the last light of a pass is gone. `card`: his own card has settled. */
export const CLANG = { back: 120, clang: 300, gap: 480, end: 1250, card: 1000, hitEnd: 460 } as const;
/** How far the swipe goes round before it stops dead: past the row, point down (the owner's picture). */
export const STOP = (385 * Math.PI) / 180;
const PULL = 0.16, REACH = 318, DOWN = Math.PI / 2, TAU = Math.PI * 2;
const RX = 90, RY = 108;

const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;

// ───────────────────────────────────────────── who is struck, and when ─────────────────────────────────────────────

/** Thane: the middle of his card, its size next to the others (he is nearer the camera in a wind-up), and which way his side's
 *  swipe goes: -1 on the enemy's side, where everything is the player's row seen in a mirror lying along the table. */
export interface Caster { x: number; y: number; k: number; up: 1 | -1 }
export interface Pt { x: number; y: number }
/** One ally in one pass. `shared`: a farther ally on the same side draws the wave that passes over this one. */
export interface Struck extends Pt { i: number; dir: 1 | -1; dist: number; far: number; shared: boolean }
/** One swing. `hurry`: it clears off a little sooner, for the swing behind it. */
export interface Pass { from: number; hurry: number; left: boolean; allies: Struck[] }

/** One swing at `targets` (Thane's card at `S`), starting `from` ms in. */
export function planPass(S: Pt, targets: readonly Pt[], from = 0, hurry = 0): Pass {
  const dist = targets.map((T) => Math.max(1, Math.abs(T.x - S.x))), far = Math.max(1, ...dist);
  const dir = targets.map((T): 1 | -1 => (T.x < S.x ? -1 : 1));
  return {
    from, hurry, left: dir.every((d) => d < 0),
    allies: targets.map((T, i) => ({ x: T.x, y: T.y, i, dir: dir[i]!, dist: dist[i]!, far, shared: dist.some((d, j) => dir[j] === dir[i] && d > dist[i]!) })),
  };
}

/**
 * Sort gains into swings. Each swing strikes at most two allies, never the same one twice, so an ally given Attack twice (a
 * Gilded Thane picking it both times) is struck by two swings. `counts` = how often each target was given to, in order.
 * Returns, per target, the swings that strike it.
 */
export function clangPasses(counts: readonly number[]): number[][] {
  const load: number[] = [];
  const out: number[][] = counts.map(() => []);
  for (let round = 0; round < Math.max(0, ...counts); round++) {
    counts.forEach((n, i) => {
      if (round >= n) return;
      let p = out[i]!.length ? out[i]![out[i]!.length - 1]! + 1 : 0;
      while ((load[p] ?? 0) >= 2) p++;
      load[p] = (load[p] ?? 0) + 1;
      out[i]!.push(p);
    });
  }
  return out;
}

/** The wave leaves at the blow and reaches the farthest ally in about the same time, however wide the row. */
const speedOf = (far: number): number => Math.max(4, far / 230);
const travel = (t: number, far: number): number => speedOf(far) * 18 * Math.log(1 + Math.exp((t - CLANG.clang) / 18));
/** When the wave strikes an ally `dist` away (ms at 1x into its pass), in a pass whose farthest ally is `far` away. */
export const hitAt = (dist: number, far: number): number => CLANG.clang + 18 * Math.log(Math.max(0.05, Math.exp(dist / (18 * speedOf(far))) - 1));

// ───────────────────────────────────────────── the poses ─────────────────────────────────────────────

/** Where the blade points (before it is mirrored), how fast it moves (0..1), and how far it has come down onto the table. */
export function swing(t: number): { th: number; sp: number; drop: number } {
  const a0 = DOWN - PULL;
  if (t <= CLANG.back) return { th: DOWN - PULL * sst(35, CLANG.back, t), sp: 0, drop: 0 };
  if (t < CLANG.clang) {
    const u = (t - CLANG.back) / (CLANG.clang - CLANG.back);
    return { th: a0 + (STOP - a0) * u ** 2.1, sp: u ** 1.1, drop: 0 };
  }
  const b = t - CLANG.clang; // stuck in the table, shivering
  return {
    th: STOP - 0.17 * Math.exp(-b * 0.015) * Math.abs(Math.sin(b * 0.034)) - 0.02 * Math.exp(-b * 0.008) * Math.sin(b * 0.16),
    sp: Math.exp(-b * 0.009), drop: eOut(Math.min(1, b / 30)) * 0.85,
  };
}

/** The sword this moment, ready to draw. */
export interface SwordPose {
  x: number; y: number; rot: number; len: number;
  alpha: number; lift: number; heat: number; hot: number; glint: number; aura: number; flow: number;
}
interface Blade extends SwordPose { turned: number; sp: number; up: number; way: number }
const aim = (S: Caster, left: boolean, th: number): number => (left ? Math.PI - S.up * th : S.up * th);
export function bladeAt(t: number, S: Caster, p: Pass): Blade {
  const m = swing(t), rise = eOut(seg(t, 0, 95)), out0 = 530 - p.hurry, out1 = 660 - p.hurry, b = t - CLANG.clang;
  const heat = sst(-15, 85, t) * (1 - sst(430, 620, t));
  return {
    x: S.x, y: S.y, rot: aim(S, p.left, m.th), len: lerp(130, REACH, rise) * S.k,
    alpha: sst(0, 40, t) * (1 - sst(out0, out1, t)), lift: 0.75 * rise * (1 - m.drop), heat,
    hot: 0.1 * heat + (b < 0 ? 0 : 0.8 * Math.exp(-b * 0.02)), glint: lerp(-0.2, 1.3, seg(t, 0, 110)), aura: sst(0.05, 0.8, heat), flow: t * 0.003,
    turned: Math.max(0, m.th - DOWN + PULL), sp: m.sp, up: rise * (1 - 0.5 * eIn(seg(t, out0, out1))), way: p.left ? -S.up : S.up,
  };
}

export interface CardPose { s: number; rot: number; x: number; flash: number; tint: number }
/** Thane's own card through one pass: it swells and lights as the sword does, is dragged round by the swipe, and jolts at the blow. */
export function thanePose(t: number): CardPose {
  const b = t - CLANG.clang;
  const jolt = b < 0 ? 0.12 * sst(CLANG.back, CLANG.clang, t) : 0.12 * Math.exp(-b * 0.03) - 0.09 * Math.exp(-b * 0.011) * Math.sin(b * 0.045);
  return {
    s: 1 + 0.07 * sst(0, 100, t) * (1 - sst(400, 560, t)), x: 0,
    rot: jolt - 0.05 * sst(35, CLANG.back, t) * (1 - sst(CLANG.back, 255, t)),
    flash: 0.28 * Math.sin(Math.PI * seg(t, -60, 150)) + 0.22 * sst(0, 90, t) * (1 - sst(CLANG.clang, 465, t)), tint: 2.4,
  };
}
/** A struck ally's card, `b` ms after its hit: punched in and nudged along, white hot for a moment, then cooling through gold. */
export function allyPose(b: number, dir: number): CardPose {
  if (b < 0) return { s: 1 - 0.03 * sst(-50, -5, b), rot: 0, x: 0, flash: 0, tint: 4 };
  return {
    s: 1 - 0.13 * Math.exp(-b * 0.0115) * Math.cos(b * 0.021), rot: 0, x: dir * 12 * Math.exp(-b * 0.01) * Math.cos(b * 0.012),
    flash: b < 55 ? 0.97 : 0.97 * Math.exp(-(b - 55) * 0.018), tint: lerp(4, 1.2, sst(40, 115, b)),
  };
}

// ───────────────────────────────────────────── the light ─────────────────────────────────────────────

const pts = new Float32Array(4 * 48);
const put = (i: number, x: number, y: number, w: number, u: number): void => { const o = i * 4; pts[o] = x; pts[o + 1] = y; pts[o + 2] = w; pts[o + 3] = u; };
const rim = (T: Pt, a: number, r: number, k = 1): Pt => ({ x: T.x + Math.cos(a) * RX * k * r, y: T.y + Math.sin(a) * RY * k * r });

/** Light standing open under a card: a soft disc with slow rays. */
const aura = (e: FireBuf, T: Pt, k: number, r: number, alpha: number, rays: number, turn: number, seed: number, heat: number): void =>
  e.q(K.AURA, T.x, T.y, RX * r * k, RY * r * k, 0, heat, alpha, 0.35, seed, 0, rays, turn);

/** The sheet of light the blade drags over the table. */
function sheet(e: FireBuf, t: number, S: Caster, w: Blade): void {
  const back = Math.min(2.6, w.sp * 2.99, w.turned), fade = sst(0.08, 0.5, w.heat + 0.1) * (1 - sst(290, 470, t));
  if (back < 0.15 || fade <= 0) return;
  const r = w.len * 0.54, n = 40;
  for (let q = 0; q <= n; q++) {
    const v = q / n, a = w.rot - w.way * back * (1 - v);
    put(q, S.x + Math.cos(a) * r, S.y + Math.sin(a) * r, 105 * w.up * (0.75 + 0.25 * v), v);
  }
  e.ribbon(K.SILK, pts, n + 1, 0.5, fade, 0.35, 0.4, back * 0.8, t * 0.012);
}

/** One front of the wave. It faces along `dir`, bends back at the ends and trails a long soft body. */
function front(e: FireBuf, x: number, y: number, dir: number, half: number, w: number, bend: number, alpha: number, seed: number, flow: number): void {
  const n = 34;
  for (let q = 0; q <= n; q++) { const v = (q / n) * 2 - 1; put(q, x - dir * (w * 0.8 + bend * v * v), y - dir * v * half, w, q / n); }
  e.ribbon(K.WAVE, pts, n + 1, 0.6, alpha, 0.3, seed, 1.3, flow);
}

/** The wave rolling down the row to the farthest ally on its side, under the cards. It starts where Thane stands and settles
 *  onto the row: in a wind-up he has leaned back off it. */
function wave(e: FireBuf, t: number, S: Caster, a: Struck, b: number): void {
  const g = travel(t, a.far), y = lerp(S.y, a.y, sst(0, 230, g)), x = S.x + a.dir * Math.min(g, a.dist + 110);
  const alpha = sst(245, 295, t) * (1 - sst(0, 210, b)), grown = sst(0, 200, g), flow = t * 0.01, hit = hitAt(a.dist, a.far);
  const x0 = S.x + a.dir * lerp(0, a.dist * 0.8, eIn(seg(t, hit - 120, hit + 160))), x1 = x - a.dir * 30;
  if (Math.abs(x1 - x0) >= 10) { // the light it leaves on the table behind it
    for (let q = 0; q <= 26; q++) { const v = q / 26; put(q, lerp(x0, x1, v), y, lerp(120, 165, v), v); }
    e.ribbon(K.SILK, pts, 27, 0.5, 0.95 * alpha, 0.35, 0.3 + a.i * 0.2, Math.max(2, a.dist / 210), t * 0.014);
  }
  if (g > 92) front(e, x - a.dir * 92, y, a.dir, lerp(95, 150, grown), 84, 50, alpha * 0.6, 0.83 + a.i * 0.1, flow);
  front(e, x, y, a.dir, lerp(118, 184, grown), lerp(70, 128, grown), lerp(30, 70, grown), alpha, 0.2 + a.i * 0.1, flow);
  if (b < 0) e.q(K.GLOW, x - a.dir * 40, y, 150, 215, 0, 0.46, 0.75 * alpha, 0.5);
}

/** A heavy ring pushing out from under a card's rim. */
function pulse(e: FireBuf, b: number, T: Pt, far: number, alpha: number, width: number, seed: number): void {
  if (b < 0 || b > 340) return;
  const p = b / 340, u = eOut(p), r = lerp(0.95, far, u) * 1.22;
  e.q(K.RING, T.x, T.y, RX * r, RY * r, 0, 0.66, alpha * (1 - sst(0.35, 1, u * 0.6 + p * 0.4)), 0.12, seed, width, 0.3, b * 0.0005);
}

/** The wave striking an ally: all of it under the card, outward from the rim. The card itself does the rest (`allyPose`). */
function strike(e: FireBuf, b: number, a: Struck): void {
  const i = a.i;
  e.q(K.GLOW, a.x, a.y, 205, 230, 0, 0.4, 0.75 * Math.exp(-b * 0.009), 0.55);
  pulse(e, b, a, 1.9, 1, 0.15, 5 + i);
  pulse(e, b - 80, a, 1.596, 0.6, 0.09, 8 + i);
  const p = b / CLANG.hitEnd;
  if (p < 1) aura(e, a, 1, 2 + 0.7 * eOut(p), 1 - sst(0.2, 1, p), 1, b * 0.03, 0.3 + i * 0.2, 0.7);
  for (let z = 0; z < 16; z++) { // motes that drift off and go out
    const u = b / (420 + 260 * R(z, 31 + i));
    if (u >= 1) continue;
    const c = rim(a, R(z, 32 + i) * TAU, 1.02 + 0.55 * eOut(u) * (0.4 + R(z, 33))), r = (5 + 6 * R(z, 34)) * (1 - u * 0.5) * 2.2;
    e.q(K.GLOW, c.x, c.y, r, r, 0, 0.75, sst(0, 0.15, u) * (1 - u), 0.45);
  }
}

/** The blow, `b` ms after it: a white flash where the point bites and a shower of sparks, most of them thrown back along `a0`.
 *  Half skid under the cards, half fly over them (`mid`, still under the sword). */
function clang(under: FireBuf, mid: FireBuf, b: number, x: number, y: number, a0: number): void {
  if (b < 0 || b > 680) return;
  const p = b / 130, q = b / 300;
  if (p < 1) {
    mid.q(K.STAR, x, y, 190 - 60 * p, 190 - 60 * p, a0 + 0.4, 1, 1 - p * p, 0.3, 2);
    mid.q(K.GLOW, x, y, 120, 120, 0, 1, (1 - p) * 0.95, 0.45);
  }
  under.q(K.GLOW, x, y, 250, 210, 0, 0.5, 0.9 * Math.exp(-b * 0.011), 0.5);
  if (q < 1) for (let z = 0; z < 9; z++) {
    const a = a0 + (z - 4) * 0.36 + 0.2 * (R(z, 141) - 0.5), l = (70 + 120 * R(z, 142)) * eOut(q);
    under.q(K.SPARK, x + Math.cos(a) * l * 0.75, y + Math.sin(a) * l * 0.75, l * 0.5, 7 * (1 - q), a, 1, (1 - q) * 0.8, 0.35, z);
  }
  for (let z = 0; z < 110; z++) {
    const u = b / (230 + 420 * R(z, 131) ** 1.6);
    if (u >= 1) continue;
    const v = 110 + 400 * R(z, 134) ** 1.3, f = v * (1 - Math.exp(-b * 0.0085)), s = v * Math.exp(-b * 0.0085);
    const a = a0 + (R(z, 132) + R(z, 133) - 1) * 1.875 + 0.25 * (R(z, 135) - 0.5) * u, w = (3.4 + 3.6 * R(z, 136)) * (1 - 0.5 * u);
    (z & 1 ? mid : under).q(K.SPARK, x + Math.cos(a) * f, y + Math.sin(a) * f, w * 1.8 + s * 0.15, w, a, 1 - 0.55 * u, sst(1, 0.55, u) * (u > 0.45 ? 0.65 + 0.35 * Math.sin(b * 0.09 + z) : 1), 0.25, z);
  }
}

/** One pass, `t` ms (1x) into it. Returns the sword to draw, or null when it is gone. */
export function drawPass(under: FireBuf, mid: FireBuf, t: number, S: Caster, p: Pass): SwordPose | null {
  if (t < 0 || t > CLANG.end) return null;
  let sword: Blade | null = null;
  if (t <= CLANG.card) {
    const w = bladeAt(t, S, p), h = w.heat;
    under.q(K.GLOW, S.x, S.y, lerp(120, 330, h), lerp(130, 300, h), 0, 0.4, 0.55 * h, 0.5);
    sheet(under, t, S, w);
    aura(under, S, S.k, lerp(1.2, 2.55, sst(0, 1, h)), 0.95 * h * (1 - sst(255, 425, t)), 0.8, t * 0.05, 0.2, 0.6);
    const a = aim(S, p.left, STOP), l = REACH * S.k * 0.88;
    clang(under, mid, t - CLANG.clang, S.x + Math.cos(a) * l, S.y + Math.sin(a) * l, p.left ? Math.PI + S.up * 0.95 : -S.up * 0.95);
    if (w.alpha > 0.004) sword = w;
  }
  for (const a of p.allies) {
    const b = t - hitAt(a.dist, a.far);
    if (!a.shared && t > 235 && b < 260) wave(under, t, S, a, b);
    if (b >= 0) strike(under, b, a);
  }
  return sword;
}
