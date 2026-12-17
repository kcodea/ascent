/**
 * FEL FIRE, the two pictures (R-FELFIRE-FX-01). Both are pure functions of time: the same `t` always fills the same
 * pictures, so a Skip, a fast fight or a dropped frame can never leave one in a wrong state.
 *
 * - `drawBurnthrough`: Backdraft. One ember drifts to the target and lands, the card burns open like paper, fire shows
 *   behind it, and the fire bursts out (the hit). The hole then seals.
 * - `drawGasket`: one pass of Gasket's Rally. The air and the embers are drawn out of EVERY victim into Gasket, it goes
 *   quiet, and one roar goes out to all of them at once. The roar runs BEHIND the minions and only licks over the ones
 *   it hits, so a spared Demon stands clean in front of it.
 *
 * Units: a play works in "card units" (a minion is 150 wide); the layer is scaled to the real size on screen.
 */
import { type FireBuf, K, R, type StripPoint } from './fireMesh';

const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Smooth step; also works with `a > b` (it then falls instead of rising). */
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const eIn = (x: number): number => x * x * x;
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export interface Pt { x: number; y: number }
/** A card burning open. `close` (0..1) shuts its hole early: the minion is leaving the board. */
/** `size` is how big its card is now (1 = at rest, more while it is wound up to attack). */
export interface Victim extends Pt { close: number; size?: number }

/** The spine every strip is built in: reused, so a frame allocates nothing. */
const spine: StripPoint[] = Array.from({ length: 16 }, () => [0, 0, 0, 0, 0, 0, 0] as StripPoint);
const put = (i: number, x: number, y: number, w: number, h: number, a: number, er: number, u: number): void => {
  const p = spine[i]!;
  p[0] = x; p[1] = y; p[2] = w; p[3] = h; p[4] = a; p[5] = er; p[6] = u;
};

/** Sparks thrown out from a point, each drawn along its own flight. */
function sparks(e: FireBuf, t: number, x: number, y: number, n: number, sd: number, sp: number, life: number, dir = 0, cone = Math.PI, g = 420, up = 0): void {
  if (t < 0 || t > life * 1.2) return;
  const dr = Math.exp(-t * 0.006), f = (1 - dr) / 6, tt = t / 1000;
  for (let k = 0; k < n; k++) {
    const p = t / (life * (0.45 + 0.75 * R(k, sd)));
    if (p >= 1) continue;
    const a = dir + (R(k, sd + 1) * 2 - 1) * cone, s = sp * (0.25 + 0.95 * R(k, sd + 2)), vx = Math.cos(a) * s, vy = Math.sin(a) * s - up;
    const dx = vx * dr, dy = vy * dr + g * tt, z = (2.2 + 3.2 * R(k, sd + 3)) * (1 - p * 0.6);
    e.q(K.SPARK, x + vx * f, y + vy * f + 0.5 * g * tt * tt, z * 1.6 + Math.hypot(dx, dy) * 0.022, z, Math.atan2(dy, dx), 1 - p * 0.55, sst(1, 0.6, p), 0.75, k);
  }
}
function embers(e: FireBuf, t: number, x: number, y: number, n: number, sd: number, w: number, h: number, rise: number, life: number, delay: number): void {
  if (t < 0) return;
  for (let k = 0; k < n; k++) {
    const p = (t - R(k, sd) * delay) / (life * (0.5 + 0.5 * R(k, sd + 1)));
    if (p <= 0 || p >= 1) continue;
    const X = x + (R(k, sd + 2) * 2 - 1) * w + Math.sin(p * 7 + k) * 12, Y = y + (R(k, sd + 3) * 2 - 1) * h - rise * p * (0.5 + R(k, sd + 4));
    const z = (2 + 2.6 * R(k, sd + 5)) * (1 - p * 0.5);
    e.q(K.GLOW, X, Y, z * 3.4, z * 3.4, 0, 0.55, 0.5 * (1 - p), 1, k);
    e.q(K.GLOW, X, Y, z * 1.5, z * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5, k);
  }
}
function smoke(e: FireBuf, t: number, x: number, y: number, n: number, sd: number, w: number, size: number, al: number, rise = 120): void {
  if (t < 0) return;
  for (let k = 0; k < n; k++) {
    const p = (t - R(k, sd + 1) * 120) / (800 * (0.6 + 0.4 * R(k, sd)));
    if (p <= 0 || p >= 1) continue;
    const z = size * (0.6 + 0.6 * R(k, sd + 2)) * (0.55 + 0.9 * eOut(p));
    e.q(K.SMOKE, x + (R(k, sd + 3) * 2 - 1) * w * (1 + p * 0.5), y - rise * p * (0.5 + 0.7 * R(k, sd + 4)), z, z, R(k, sd + 5) * 6 + p, 0.5 * (1 - p), al * sst(0, 0.15, p) * (1 - p), 0, k + sd, p * 0.75, 1, -p * 0.12);
  }
}

// ───────────────────────────────────────── BURNTHROUGH (Backdraft) ─────────────────────────────────────────
/** When the ember lands and the card starts to burn, when the fire bursts out (the hit), and when all of it is gone. */
export const BURN = { lands: 270, impact: 440, sealFrom: 620, sealed: 930, end: 1120 } as const;

/** The struck card's own small moves: it trembles as it burns, then the burst swells it. */
export function burnPose(t: number): { x: number; y: number; s: number } {
  if (t < BURN.lands) return { x: 0, y: 0, s: 1 };
  const b = t - BURN.impact;
  if (b < 0) {
    const u = seg(t, BURN.lands, BURN.impact);
    return { x: Math.sin(t * 0.16) * 2.4 * u, y: Math.cos(t * 0.19) * 1.6 * u, s: 1 - 0.05 * u * u };
  }
  return { x: 0, y: 0, s: 1 + 0.13 * Math.exp(-b * 0.0085) * Math.cos(b * 0.018) };
}

/** How far open the hole is (0 shut): it catches, opens, holds through the burst, then seals. */
export function burnOpen(t: number, close = 0): number {
  const g = t - BURN.lands;
  if (g <= 0 || t >= BURN.sealed) return 0;
  const o = 0.66 * (0.25 * eOut(seg(g, 0, 60)) + 0.75 * eIO(seg(g, 20, 165))) + 0.06 * sst(165, 200, g);
  return o * (1 - eIO(seg(t, BURN.sealFrom, BURN.sealed))) * (1 - close);
}

/** One ember and one burning card. `i` alternates which side the ember swings round, so a Gilded pair reads as two. */
export function drawBurnthrough(over: FireBuf, under: FireBuf, t: number, S: Pt, T: Victim, i: number): void {
  let dx = T.x - S.x, dy = T.y - S.y;
  const L = Math.hypot(dx, dy) || 1;
  dx /= L; dy /= L;
  const s0 = S.x + dx * 70, s1 = S.y + dy * 70, sg = i % 2 ? -1 : 1;
  const bx = lerp(s0, T.x, 0.5) - dy * 95 * sg, by = lerp(s1, T.y, 0.5) + dx * 95 * sg;
  const px = (u: number): number => (1 - u) * (1 - u) * s0 + 2 * u * (1 - u) * bx + u * u * T.x;
  const py = (u: number): number => (1 - u) * (1 - u) * s1 + 2 * u * (1 - u) * by + u * u * T.y;
  const along = (v: number): number => eIO(seg(v, 30, 272)) * 0.55 + seg(v, 30, 272) * 0.45;
  if (t < 285) {
    const u = along(t), x = px(u), y = py(u), al = sst(0, 50, t), fl = 1 + 0.18 * Math.sin(t * 0.09);
    for (let k = 0; k <= 14; k++) {
      const v = k / 14, q = Math.max(0, u - 0.3 * (1 - v));
      put(k, px(q), py(q), 1 + 9 * v, 0.45 + 0.5 * v, al * v, 0.35 * (1 - v), v);
    }
    over.strip(spine, 15, 0.2, 0.5, t * 0.003, 0.3);
    over.q(K.GLOW, x, y, 62 * fl, 62 * fl, 0, 0.5, 0.75 * al, 0.8);
    over.q(K.FLAME, x, y, 25 * fl, 25 * fl, 0, 1, al, 0.1, 2, 0, 1.2, -t * 0.002);
    over.q(K.GLOW, x, y, 13, 13, 0, 1, al, 0.5);
    for (let k = 0; k < 16; k++) {
      const b = 40 + k * 14, g = t - b;
      if (g < 0 || g > 240) continue;
      const q = along(b), z = 4.5 * (1 - g / 300);
      over.q(K.GLOW, px(q) + ((R(k, 3) - 0.5) * 26 * g) / 240, py(q) + (R(k, 4) - 0.5) * 20 + g * 0.07, z, z, 0, 0.85 - (0.3 * g) / 240, 1 - g / 240, 0.6);
    }
  }
  if (t < BURN.lands) return;
  const g = t - BURN.lands, m = t - BURN.impact, pose = burnPose(t), z0 = T.size ?? 1, x = T.x + pose.x, y = T.y + pose.y, o = burnOpen(t, T.close);
  under.q(K.GLOW, T.x, T.y, 360, 290, 0, 0.45, 0.65 * sst(0, 170, g) * (1 - sst(300, 700, g)), 0.8);
  over.q(K.HOLE, x, y - 2, 74 * pose.s * z0, 97 * pose.s * z0, 0, 1, 1, 0, 0.37 + i * 0.21, o, 1, -g * 0.0011);
  if (g < 130) over.q(K.STAR, x, y, 120, 120, 0, 1, (1 - g / 130) * 0.9, 0.6, 4);
  if (o > 0.05) over.q(K.GLOW, x, y, 208 * o, 240 * o, 0, 0.5, 0.45 * sst(0, 0.5, o), 1);
  if (o > 0.02) {
    for (let k = 0; k < 20; k++) {
      const p = (g - 60 - R(k, 71) * 400) / (210 + 170 * R(k, 72));
      if (p <= 0 || p >= 1) continue;
      const a = R(k, 73) * TAU, X = x + Math.cos(a) * o * 62, Y = y + Math.sin(a) * o * 71, len = (26 + 46 * R(k, 74)) * (0.5 + 0.7 * p) * (m > 0 ? 1.2 : 0.75);
      over.q(K.TONGUE, X, Y - len * 0.6 - 22 * p, len * 0.5, len, (X - x) * 0.004, 0.95 - p * 0.65, 1, 0.1, k, 0.04 + p * 0.66, 1, g * 0.0016);
    }
  }
  if (m < 0) { sparks(over, g, x, y, 12, 80 + i, 260, 260, 0, Math.PI, 200); return; }
  for (let k = 0; k < 24; k++) {
    const p = (m - R(k, 83) * 45) / (200 + 190 * R(k, 82));
    if (p <= 0 || p >= 1) continue;
    const a = (k / 24) * TAU + R(k, 81), r = 30 + eOut(p) * (62 + 78 * R(k, 84)), z = (22 + 30 * R(k, 85)) * (0.5 + eOut(p));
    over.q(K.FLAME, x + Math.cos(a) * r, y + Math.sin(a) * r * 1.08 - 46 * p * p, z, z, a + p, 1.05 - p, 1, 0.06, k * 1.7, 0.02 + p * 0.72, 1.4, -p * 0.25);
  }
  for (let k = 0; k < 13; k++) {
    const p = (m - R(k, 88) * 60) / (280 + 220 * R(k, 87));
    if (p <= 0 || p >= 1) continue;
    const a = -Math.PI / 2 + (R(k, 86) * 2 - 1) * 1.25, len = (80 + 80 * R(k, 89)) * (0.35 + 0.8 * eOut(p));
    over.q(K.TONGUE, x + Math.cos(a) * (34 + len * 0.62), y + Math.sin(a) * (34 + len * 0.62), len * 0.42, len * 0.8, a + Math.PI / 2, 1.05 - p * 0.7, 1, 0.12, k + 3, 0.02 + p * 0.7, 1, m * 0.0017);
  }
  over.q(K.STAR, x, y, 250, 250, 0.2, 1, 1 - sst(0, 150, m), 0.6, 6);
  over.q(K.GLOW, x, y, 220, 220, 0, 0.5, 0.8 * Math.exp(-m * 0.006), 0.85);
  const rr = 70 + 200 * eOut(clamp(m / 340));
  over.q(K.RING, x, y, rr, rr * 1.15, 0, 0.75, 0.4 * (1 - sst(40, 260, m)), 0.5, 7, 0.09, 0.35, m * 0.0004);
  sparks(over, m, x, y, 40, 90 + i, 820, 600, 0, Math.PI, 420, 140);
  embers(over, m - 40, x, y, 24, 95 + i, 80, 90, 190, 450, 190);
  smoke(over, m - 120, x, y - 50, 6, 99 + i, 50, 50, 0.42 * (1 - sst(480, 680, m)));
}

// ───────────────────────────────────────── HELLFIRE'S LOW ROAR ─────────────────────────────────────────
/** When it reaches the enemies, and when all of it is gone. Short: it can fire on every swing and every death. */
export const HELL = { impact: 170, end: 520 } as const;

/** One low rush of fire from the Demon to every enemy, all of it BEHIND the minions: no card, stat or number is ever
 *  covered, so it can fire again and again. Each enemy is lit from behind as it is hit. */
export function drawHellfire(under: FireBuf, t: number, S: Pt, victims: readonly Pt[]): void {
  const f = eOut(clamp(t / HELL.impact)), m = t - HELL.impact, r = eIO(seg(m, 0, 170));
  under.q(K.GLOW, S.x, S.y, 150, 160, 0, 0.5, 0.7 * sst(0, 50, t) * (1 - sst(90, 260, t)), 0.8);
  for (let i = 0; i < victims.length; i++) {
    const V = victims[i]!;
    let dx = V.x - S.x, dy = V.y - S.y;
    const L = Math.hypot(dx, dy) || 1;
    dx /= L; dy /= L;
    const nx = -dy, ny = dx, bow = (R(i, 371) - 0.5) * 0.16 * L, x0 = S.x + dx * 50, y0 = S.y + dy * 50, LL = L - 50;
    if (r < 1) {
      for (let k = 0; k < 11; k++) {
        const v = k / 10, u = lerp(r, f, v), c = Math.sin(Math.PI * u) * bow + Math.sin(u * 8 - t * 0.03 + i) * 6 * u;
        const tip = Math.sqrt(Math.max(0, 1 - clamp((v - 0.7) / 0.305) ** 2));
        put(k, x0 + dx * LL * u + nx * c, y0 + dy * LL * u + ny * c, (26 + 52 * u) * tip * (0.3 + 0.7 * v), 0.48 + 0.34 * v, 1, 0.16 + 0.4 * sst(0, 150, m) + 0.28 * (1 - v), u);
      }
      under.strip(spine, 11, i * 0.31, 0.5 + L * 0.0005, t * 0.004, 0.1);
    }
    for (let k = 0; k < 7; k++) { // loose flame tumbling along with it
      const s = i * 13 + k, g = t - 20 - R(s, 381) * 110, p = g / (190 + 170 * R(s, 382));
      if (p <= 0 || p >= 1) continue;
      const u = clamp((1 - Math.exp(-g * 0.014)) * (0.45 + 0.6 * R(s, 383))), c = Math.sin(Math.PI * u) * bow + (R(s, 384) * 2 - 1) * (10 + 46 * u), z = (24 + 30 * R(s, 385)) * (0.55 + 0.5 * u + 0.4 * p);
      under.q(K.FLAME, x0 + dx * LL * u + nx * c, y0 + dy * LL * u + ny * c - 26 * p * p, z, z, R(s, 386) * 6 + p, 1 - p, 1, 0.06, s * 1.3, 0.05 + p * 0.78, 1.5, -p * 0.22);
    }
    if (m < 0) continue;
    under.q(K.GLOW, V.x, V.y, 170, 190, 0, 0.5, 0.95 * Math.exp(-m * 0.011), 0.85);
    for (let k = 0; k < 9; k++) { // fire jumps out from behind the card, low and short
      const s = i * 19 + k, p = (m - R(s, 372) * 30) / (170 + 150 * R(s, 373));
      if (p <= 0 || p >= 1) continue;
      const a = ((k + R(s, 374)) / 9) * TAU, rim = 0.92 + 0.32 * eOut(p), z = (32 + 26 * R(s, 375)) * (0.6 + 0.6 * eOut(p));
      under.q(K.FLAME, V.x + Math.cos(a) * 74 * rim, V.y + Math.sin(a) * 92 * rim - 26 * p * p, z, z, a + p, 1 - p, 1, 0.06, s * 1.3, 0.03 + p * 0.78, 1.4, -p * 0.25);
    }
    sparks(under, m, V.x, V.y, 5, 480 + i * 3, 640, 260, Math.atan2(dy, dx), 1.4);
  }
}

// ───────────────────────────────────────── ONE PASS OF GASKET ─────────────────────────────────────────
/** How long after the hit (ms at 1x) the fire is gone. */
export const GASKET_TAIL = 720;
export interface GasketPlan { pullFrom: number; quietFrom: number; roarFrom: number; land: number }
/** Pure: the beats of a pass that lands `land` ms from now: draw in, a quiet blink, then the roar leaves just early
 *  enough to arrive with the damage. A short wait squeezes every part instead of dropping one. */
export function gasketPlan(land: number): GasketPlan {
  const L = Math.max(1, land), roar = Math.min(100, L * 0.2), quiet = Math.min(90, L * 0.15), pull = Math.min(440, L - roar - quiet);
  return { pullFrom: L - roar - quiet - pull, quietFrom: L - roar - quiet, roarFrom: L - roar, land: L };
}

export interface GasketScene { S: Pt; victims: readonly Pt[]; spared: readonly Pt[] }
/** Is this point on a spared minion's card? A picture that would cross one is drawn behind it instead. */
export function onSpared(x: number, y: number, spared: readonly Pt[]): boolean {
  for (const s of spared) if (Math.abs(x - s.x) < 100 && Math.abs(y - s.y) < 126) return true;
  return false;
}

/** Is a spared minion right beside this one? Its loose sparks then fly behind the row. */
function nearSpared(v: Pt, spared: readonly Pt[]): boolean {
  for (const s of spared) if (Math.abs(v.x - s.x) < 260 && Math.abs(v.y - s.y) < 260) return true;
  return false;
}

function drawPull(over: FireBuf, under: FireBuf, t: number, sc: GasketScene, plan: GasketPlan): void {
  const { S, victims, spared } = sc, pull = seg(t, plan.pullFrom, plan.quietFrom);
  for (let i = 0; i < victims.length; i++) {
    const V = victims[i]!, dx = S.x - V.x, dy = S.y - V.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, bow = (R(i, 301) - 0.5) * 0.34 * L;
    // The light leaves the card.
    over.q(K.DARK, V.x, V.y, 92, 116, 0, 0, 0.6 * sst(0.1, 1, pull), 0);
    // A thin draught of fel light runs from the card to Gasket, behind the row.
    const head = eIn(clamp(pull * 1.25)), tail = eIn(clamp(pull * 1.25 - 0.28));
    if (head > tail + 0.01) {
      for (let k = 0; k <= 10; k++) {
        const u = lerp(tail, head, k / 10), c = Math.sin(Math.PI * u) * bow;
        put(k, V.x + dx * u + nx * c, V.y + dy * u + ny * c, lerp(44, 14, u) * Math.sin(Math.PI * (0.12 + k * 0.08)), 0.55, sst(0, 0.12, pull), 0.1, u);
      }
      under.strip(spine, 11, i * 0.37, 1.2, -t * 0.003, 0.3);
    }
    for (let k = 0; k < 11; k++) {
      const s = i * 31 + k, p = (pull - R(s, 302) * 0.55) / (0.3 + 0.15 * R(s, 303));
      if (p <= 0 || p >= 1) continue;
      const a = R(s, 304) * TAU, ox = V.x + Math.cos(a) * 74, oy = V.y + Math.sin(a) * 94, sd = (R(s, 305) - 0.5) * 90 + bow;
      const pz = Math.max(0, p - 0.09), z = eIn(p) * 0.9 + p * 0.1, z0 = eIn(pz) * 0.9 + pz * 0.1, c1 = Math.sin(Math.PI * z) * sd, c0 = Math.sin(Math.PI * z0) * sd;
      const x1 = lerp(ox, S.x, z) + nx * c1, y1 = lerp(oy, S.y, z) + ny * c1, x0 = lerp(ox, S.x, z0) + nx * c0, y0 = lerp(oy, S.y, z0) + ny * c0;
      const w = 3.6 + 5 * R(s, 306), layer = onSpared(x1, y1, spared) ? under : over;
      layer.q(K.SPARK, (x1 + x0) / 2, (y1 + y0) / 2, w * 1.9 + Math.hypot(x1 - x0, y1 - y0) * 0.55, w, Math.atan2(y1 - y0, x1 - x0), 0.42 + 0.4 * p, sst(0, 0.2, p), 0.4, s);
    }
  }
  // Gasket fills: a glow behind it, a ring closing on it, and one hot point that shrinks in the quiet.
  const c = sst(0.25, 1, pull), z = c * (1 - 0.6 * sst(0, 1, seg(t, plan.quietFrom, plan.roarFrom)));
  under.q(K.GLOW, S.x, S.y, 240 * z, 250 * z, 0, 0.5, 0.9 * c, 0.7);
  over.q(K.GLOW, S.x, S.y, 90 * z, 90 * z, 0, 0.5, 0.7 * c, 0.7);
  over.q(K.GLOW, S.x, S.y, 38 * z, 38 * z, 0, 1, c, 0.7);
  if (pull < 1) {
    const r = lerp(250, 40, eIn(pull));
    under.q(K.RING, S.x, S.y, r, r, 0, 0.75, 0.75 * sst(0, 0.4, pull) * (1 - sst(0.9, 1, pull)), 0.5, 3, 0.09, 0.35, t * 0.0006);
  }
  const close = seg(t, lerp(plan.pullFrom, plan.quietFrom, 0.4), plan.roarFrom) * 1.5;
  for (let k = 0; k < 14; k++) { // the last of the air, close in
    const p = (close - R(k, 311)) / 0.5;
    if (p <= 0 || p >= 1) continue;
    const a = R(k, 312) * TAU + p * 0.9, r = lerp(130, 16, eIn(p));
    over.q(K.SPARK, S.x + Math.cos(a) * r, S.y + Math.sin(a) * r, 13 + 10 * p, 2.6, a + Math.PI, 0.9, sst(0, 0.3, p) * 0.9, 0.6, k);
  }
}

function drawRoar(over: FireBuf, under: FireBuf, t: number, sc: GasketScene, plan: GasketPlan): void {
  const { S, victims, spared } = sc, j = t - plan.roarFrom, m = t - plan.land;
  const f = eOut(clamp(j / (plan.land - plan.roarFrom))), r = eIO(seg(m, 40, 300)), hot = j * 0.004;
  under.q(K.GLOW, S.x, S.y, 620, 480, 0, 0.45, 0.75 * sst(0, 60, j) * (1 - sst(120, 520, j)), 0.8);
  for (let i = 0; i < victims.length; i++) {
    const V = victims[i]!;
    let dx = V.x - S.x, dy = V.y - S.y;
    const L = Math.hypot(dx, dy) || 1;
    dx /= L; dy /= L;
    const nx = -dy, ny = dx, bow = (R(i, 301) - 0.5) * 0.2 * L, x0 = S.x + dx * 40, y0 = S.y + dy * 40, LL = L - 40;
    if (r < 1) {
      const eaten = 0.05 + 0.4 * sst(60, 280, m);
      for (let pass = 0; pass < 2; pass++) { // a wide body, then a white-hot core
        for (let k = 0; k < 13; k++) {
          const v = k / 12, u = lerp(r, f, v), c = Math.sin(Math.PI * u) * bow + Math.sin(u * 9 - j * 0.03 + i) * 8 * u;
          const tip = Math.sqrt(Math.max(0, 1 - clamp((v - 0.72) / 0.285) ** 2)), root = r > 0 ? Math.sqrt(sst(0, 0.3, v)) + 0.02 : 1;
          put(k, x0 + dx * LL * u + nx * c, y0 + dy * LL * u + ny * c, (pass ? 24 : 74) * (0.35 + 0.85 * u ** 0.7) * tip * root, (pass ? 1.05 : 0.5) - u * 0.1, 1, eaten + (r > 0 ? 0.35 * sst(0.25, 0, v) : 0), u);
        }
        under.strip(spine, 13, i * 0.31 + pass * 0.4, 0.5 + L * 0.0005, hot, pass ? 0.25 : 0);
      }
    }
    for (let k = 0; k < 11; k++) { // the fire it leaves hanging on its way
      const s = i * 17 + k, g = j - R(s, 321) * 130, p = g / (320 + 320 * R(s, 322));
      if (p <= 0 || p >= 1) continue;
      const u = clamp((1 - Math.exp(-g * 0.016)) * (0.5 + 0.55 * R(s, 323))), c = Math.sin(Math.PI * u) * bow + (R(s, 324) * 2 - 1) * (14 + 60 * u), z = (34 + 44 * R(s, 325)) * (0.55 + 0.5 * u + 0.5 * p);
      under.q(K.FLAME, x0 + dx * LL * u + nx * c, y0 + dy * LL * u + ny * c - 50 * p * p, z, z, R(s, 326) * 6 + p, 1 - p, 1, 0.06, s * 1.3, 0.05 + p * 0.78, 1.5, -p * 0.22);
    }
    if (m < 0) continue;
    // It lands: fire wraps the card's edge, thickest where the roar came from. The middle stays open for the number.
    const ang = Math.atan2(dy, dx);
    for (let k = 0; k < 14; k++) { // a ring of fire round the card, most of it behind
      const s = i * 29 + k, p = (m - R(s, 352) * 70) / (300 + 320 * R(s, 353));
      if (p <= 0 || p >= 1) continue;
      const a = ((k + R(s, 351)) / 14) * TAU, rim = 0.9 + 0.35 * eOut(p), z = (26 + 26 * R(s, 354)) * (0.55 + 0.75 * eOut(p));
      const X = V.x + Math.cos(a) * 74 * rim, Y = V.y + Math.sin(a) * 94 * rim - 44 * p * p;
      (k % 3 === 0 && !onSpared(X, Y, spared) ? over : under).q(K.FLAME, X, Y, z, z, a + p, 1 - p, 1, 0.06, s * 1.1, 0.03 + p * 0.76, 1.4, -p * 0.25);
    }
    for (let k = 0; k < 6; k++) {
      const s = i * 23 + k, p = (m - R(s, 332) * 70) / (320 + 280 * R(s, 333));
      if (p <= 0 || p >= 1) continue;
      const a = ang + Math.PI + (R(s, 331) * 2 - 1) * 2.6, rim = 0.95 + 0.2 * eOut(p), X = V.x + Math.cos(a) * 80 * rim, Y = V.y + Math.sin(a) * 102 * rim;
      const len = (44 + 46 * R(s, 334)) * (0.5 + 0.8 * eOut(p)) * (1 - 0.25 * p), o0 = Math.atan2(Y - V.y, X - V.x), aa = lerp(o0 > Math.PI / 2 ? o0 - TAU : o0, -Math.PI / 2, 0.3 + 0.5 * p);
      const tipped = onSpared(X + Math.cos(aa) * len, Y + Math.sin(aa) * len - 18 * p, spared) || onSpared(X, Y, spared);
      (tipped ? under : over).q(K.TONGUE, X + Math.cos(aa) * len * 0.45, Y + Math.sin(aa) * len * 0.45 - 18 * p, len * 0.72, len, aa + Math.PI / 2, 1 - p * 0.75, 1, 0.1, s, 0.02 + p * 0.7, 1, m * 0.0016);
    }
    over.q(K.GLOW, V.x, V.y, 130, 150, 0, 0.42, 0.45 * Math.exp(-m * 0.009), 0.9);
    over.q(K.STAR, V.x - dx * 66, V.y - dy * 84, 84, 84, i, 0.9, 1 - sst(0, 110, m), 0.5, i + 9);
    sparks(nearSpared(V, spared) ? under : over, m, V.x, V.y, 8, 400 + i * 5, 620, 420, ang, 1.5);
    smoke(under, m - 60, V.x, V.y - 30, 2, 460 + i * 7, 60, 54, 0.4 * (1 - sst(480, 700, m)));
  }
  // The mouth of the blast: flames thrown outward round Gasket's rim.
  for (let k = 0; k < 26; k++) {
    const p = (j - R(k, 341) * 60) / (190 + 200 * R(k, 342));
    if (p <= 0 || p >= 1) continue;
    const a = (k / 26) * TAU + R(k, 343) * 0.5, rr = 40 + eOut(p) * (70 + 60 * R(k, 344)), X = S.x + Math.cos(a) * rr, Y = S.y + Math.sin(a) * rr * 1.1 - 30 * p * p, z = (20 + 26 * R(k, 345)) * (0.5 + eOut(p));
    (onSpared(X, Y, spared) ? under : over).q(K.FLAME, X, Y, z, z, a + p, 1.05 - p, 1, 0.06, k * 1.7, 0.04 + p * 0.74, 1.4, -p * 0.25);
  }
  over.q(K.STAR, S.x, S.y, 200, 200, j * 0.001, 1, 1 - sst(20, 170, j), 0.6, 2);
  over.q(K.GLOW, S.x, S.y, 150, 150, 0, 0.6, 0.8 * (1 - sst(50, 260, j)), 0.8);
  const wave = 110 + 620 * eOut(clamp(j / 420));
  under.q(K.RING, S.x, S.y, wave, wave, 0, 0.62, 0.4 * (1 - sst(60, 320, j)), 0.6, 5, 0.03, 0.3, j * 0.0004);
  sparks(under, j, S.x, S.y, 22, 350, 1100, 520);
}

/** One pass at `t`, on its plan: the pull and the quiet, then the roar. */
export function drawGasket(over: FireBuf, under: FireBuf, t: number, sc: GasketScene, plan: GasketPlan): void {
  if (t <= plan.pullFrom) return;
  if (t < plan.roarFrom) drawPull(over, under, t, sc, plan); else drawRoar(over, under, t, sc, plan);
}
