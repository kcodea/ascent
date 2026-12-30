/**
 * VENOM VOLLEY, "BAD BLOOD" (2026-12-30): one bright dart. Glowing veins spread from the wound across the enemy's portrait, beat
 * like a heart, and burst. The bigger the hit, the further the veins reach and the more they beat; at Tier 4 they lash out across
 * the table on every beat.
 *
 * Ported as it was from the concept the owner picked (concept I, with a low heartbeat in place of the bell). Pure function of
 * time: `draw(list, t)`.
 */
import type { PaintTiming } from '../heroAttack/paint/paintConfig';
import type { PaintSound } from '../heroAttack/paint/paintedAttack';
import { K, type PaintList, type Rgb, type StripPoint } from '../heroAttack/paint/paintList';
import { R, TAU, back, bump, clamp, in2, out3, sst, wob, type Vec } from '../heroAttack/paint/paintMath';
import { arc, cling, crown, hurt, portrait, puff, ring, sparks, trail, WARM, type TierBase, type World } from '../heroAttack/paint/paintPieces';

const VENOM: Rgb = [0.35, 0.95, 0.2];
const HIT = 1980, STRUCK = 420;

/** `reach`: how much of the face the veins cover. `beats`: when they beat. */
export interface BloodTier extends PaintTiming { reach: number; beats: readonly number[] }
/** How long it runs on after the blow. */
export const BLOOD_AFTER = 1120;
export const BLOOD_TIERS: readonly [BloodTier, BloodTier, BloodTier, BloodTier] = [
  { hit: HIT, ts: 0.5, reach: 0.42, beats: [] }, { hit: HIT, ts: 0.66, reach: 0.66, beats: [1580] },
  { hit: HIT, ts: 0.84, reach: 0.9, beats: [1240, 1580] }, { hit: HIT, ts: 1, reach: 1.02, beats: [1240, 1580] },
];

export const bloodSounds = (q: BloodTier & TierBase): PaintSound[] => [
  [60, 'fx/arrow-fly-a', 0.8, 1.1], [STRUCK, 'fx/arrow-thump-a', 0.9], [560, 'fx/heal-puff-e', 0.35, 0.7],
  // A low heartbeat: two soft thumps per beat.
  ...q.beats.flatMap((x, i): PaintSound[] => [[x, 'fx/fireworks-thump', 0.9 + 0.15 * i, 0.72], [x + 110, 'fx/fireworks-thump', 0.6 + 0.1 * i, 0.6], [x + 20, 'fx/ink-splat', 0.35, 0.55]]),
  [1240, 'fx/ancient-tendril-death-launch', 0.5, 1.1, 0.7, 4],
  [HIT, 'fx/splatty-impact', 0.9, 0.9], [HIT, 'fx/big-pull-boom', 0.45, 1.2, 1.2, 4], [HIT + 80, 'fx/heal-puff-e', 0.4, 0.6, undefined, 3],
];

/** The veins, grown once from a fixed seed, in a 112 unit disc about the wound. `g`: how many forks from the root. */
interface Vein { p: readonly Vec[]; w: number; g: number }
const VEINS: readonly Vein[] = ((): Vein[] => {
  const out: Vein[] = [];
  const grow = (x: number, y: number, a: number, len: number, w: number, g: number, s: number): void => {
    const p: Vec[] = [{ x, y }];
    for (let i = 0; i < 9; i++) {
      a += (R(out.length * 13 + i, s) - 0.5) * 0.75;
      x += (Math.cos(a) * len) / 9; y += (Math.sin(a) * len) / 9;
      p.push({ x, y });
      if (g < 2 && i % 3 === 2) grow(x, y, a + (R(out.length * 7 + i, s + 1) < 0.5 ? -1 : 1) * (0.55 + 0.4 * R(i, s + 2)), len * 0.55, w * 0.62, g + 1, s + 3);
    }
    out.push({ p, w, g });
  };
  for (let k = 0; k < 9; k++) grow(0, 0, (k * TAU) / 9 + R(k, 5) * 0.4, 96 + R(k, 6) * 30, 7, 0, k * 11 + 2);
  return out;
})();

function veins(e: PaintList, x: number, y: number, u: number, s: number, w: number, heat: number, phase: number): void {
  if (u <= 0) return;
  e.use('green');
  for (const v of VEINS) {
    const q = clamp((u - v.g * 0.26) / 0.48), pts: StripPoint[] = [], n = v.p.length - 1;
    if (q <= 0) continue;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      if (f > q + 0.12) break;
      const p = v.p[i]!, r = Math.hypot(p.x, p.y), m = r > 112 ? 112 / r : 1;
      pts.push([x + p.x * m * s, y + p.y * m * s, v.w * (1 - 0.6 * f) * clamp((q - f) / 0.12 + 0.2) * w, heat, 1, 0]);
    }
    if (pts.length < 3) continue;
    e.strip(pts.map((p) => [p[0], p[1], p[2] * 2.6, 0.55, 0.35, 0] as const), 3, 1, 0, 1);
    e.strip(pts, v.g + 3, 0.6, phase, 0);
  }
}

function dart(e: PaintList, p: Vec, a: number, k: number): void {
  e.use('green');
  e.q(K.GLOW, p.x, p.y, 80 * k, 40 * k, a, 0.7, 0.7, 1);
  e.q(K.SPARK, p.x, p.y, 88 * k, 15 * k, a, 0.95, 1, 0, 1);
  e.q(K.SPARK, p.x + Math.cos(a) * 10, p.y + Math.sin(a) * 10, 64 * k, 8 * k, a, 1, 1, 1, 2);
}

/** Strands of venom that lash out from a point; `pull` 1 draws them back in. */
function whips(e: PaintList, b: number, x: number, y: number, R0: number, n: number, o: { dur: number; sd: number; pull?: number; r0?: number }): void {
  if (b < 0 || b > o.dur) return;
  const u = b / o.dur, re = out3(u * 2.6) * (1 - in2((u - 0.45) / 0.55) * (o.pull ?? 0));
  e.use('green');
  for (let i = 0; i < n; i++) {
    const a0 = ((i + R(i, o.sd) * 0.8) * TAU) / n, L = R0 * (0.7 + 0.6 * R(i, o.sd + 1)), tw = (R(i, o.sd + 2) - 0.5) * 2.6, pts: StripPoint[] = [];
    for (let j = 0; j <= 16; j++) {
      const v = j / 16, r = (o.r0 ?? 90) + L * v * re, a = a0 + tw * v * v * re + Math.sin(v * 7 - b * 0.014 + i) * 0.1 * v;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r, (15 * (1 - v) + 3) * (1 - sst(0.55, 1, u)), 0.7 + 0.3 * (1 - v), 1 - 0.4 * v, sst(0.5, 1, u) * 0.8]);
    }
    e.strip(pts.map((p) => [p[0], p[1], p[2] * 2.7, 0.55, 0.4 * p[4], p[5]] as const), i + 31, 2, b * 0.001, 1);
    e.strip(pts, i + 3, 1.2, b * 0.0014, 0);
  }
}

/** Bubbles that swell and pop in the pool. */
function boil(e: PaintList, b: number, x: number, y: number, R0: number, n: number): void {
  const sd = 61, life = 260;
  e.use('green');
  for (let i = 0; i < n; i++) {
    const z = b - R(i, sd) * 520 - 60;
    if (z < 0 || z > life) continue;
    const a = R(i, sd + 1) * TAU, r = R0 * Math.sqrt(R(i, sd + 2)), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r - z * 0.05, s = (13 + 24 * R(i, sd + 3)) * back(z / 140, 1.6), u = z / life;
    if (u < 0.72) {
      e.q(K.GLOW, X, Y, s * 1.5, s * 1.5, 0, 0.5, 0.45, 0);
      e.q(K.RING, X, Y, s * 1.25, s * 1.25, 0, 0.8, 0.95, 0, i, 0.16, 0.1, 0);
      e.q(K.GLOW, X - s * 0.32, Y - s * 0.38, s * 0.42, s * 0.34, 0, 1, 1, 1);
    } else {
      const v = (u - 0.72) / 0.28, w = s * (1.3 + 0.9 * v);
      e.q(K.RING, X, Y, w, w, 0, 0.95, 1 - v, 1, i, 0.08, 0.1, 0);
      sparks(e, v * 120, X, Y, 5, { sp: 0.5, sd: i * 3, life: 180, size: 0.6 });
    }
  }
}

/** The burst: thick glowing venom erupts, whips out in strands, boils, and leaves a toxic cloud. */
function burst(e: PaintList, b: number, p: Vec, q: BloodTier & TierBase): void {
  if (b < 0) return;
  const { x, y } = p, k = q.k, T = q.n;
  puff(e, b, x, y, 5 + T * 3, { pal: 'green', sp: 0.35 + 0.13 * T, size: 52 + 17 * T, life: 640 + T * 120, al: 0.3, heat: 0.3, sd: 14 });
  e.use('green');
  if (b < 200) {
    const s = (240 + 90 * T) * k * 0.9;
    e.q(K.STAR, x, y, s, s, 0.4 + b * 0.002, 0.92, (1 - b / 200) * 0.62, 1, 5);
    e.q(K.GLOW, x, y, 340 * k, 340 * k, 0, 0.55, (1 - b / 200) * 0.8, 1);
  }
  ring(e, b, x, y, (290 + 58 * T) * k, 520, { al: 0.85, w: 0.1 });
  whips(e, b, x, y, (100 + 75 * T) * k, 3 + T * 2, { dur: 460 + T * 60, sd: T * 5 });
  crown(e, b, x, y, (135 + 42 * T) * k, { sd: 33 + T, n: 6 + T * 3, dur: 600 + T * 90 });
  if (T > 3) crown(e, b - 120, x, y, 360, { sd: 53, n: 15, dur: 680, open: true });
  cling(e, b, x, y, 118, { life: 380 + T * 60, n: 4 + T, sd: 77, k: 0.8 });
  e.pour('venom', 1, b);
  e.use('green');
  e.q(K.GLOW, x, y, (200 + 70 * T) * k, (200 + 70 * T) * k, 0, 0.4, 0.2 * (1 - sst(200, 700, b)), 1);
  boil(e, b - 90, x, y, (110 + 50 * T) * k, 3 + T * 4);
  e.use('green');
  sparks(e, b, x, y, 8 + T * 8, { sp: 0.95 + 0.2 * T, sd: 51, life: 460 + T * 30 });
}

export function drawBadBlood(e: PaintList, t: number, d: World, q: BloodTier & TierBase): void {
  const b = t - HIT, spread = sst(480, 1220, t) * (1 - sst(HIT, HIT + 120, t)), swell = bump(t, 1700, 1960, HIT, HIT + 30);
  let beat = 0;
  q.beats.forEach((x, i) => { const z = t - x; if (z >= 0) beat += (1 + 0.3 * i) * Math.exp(-z * 0.009) * Math.sin(Math.min(Math.PI, z * 0.022)); });

  const F = hurt(d, t, [STRUCK], HIT, 1.25 * q.k), size = 1 + beat * 0.09 + swell * 0.13 * q.k, shiver = Math.sin(t * 0.13) * swell * 3;
  e.use('green');
  portrait(e, d, 'foe', d.B, { ...F, x: F.x + shiver, s: size, ramp: clamp(spread * 0.5 * q.reach + beat * 0.3) * 0.62, flash: Math.max(F.flash, swell * 0.25), tc: F.flash > 0.2 ? WARM : VENOM });
  const w = { x: d.B.x + F.x + shiver, y: d.B.y + F.y };
  veins(e, w.x, w.y, spread * q.reach, size, 1 + beat * 0.9 + swell * 0.5, 0.62 + beat * 0.4 + swell * 0.3, t * 0.0008);

  const wind = bump(t, 0, 200, 230, 300), lean = -30 * wind + 24 * Math.max(0, wob(t - 250, 0.02, 0.01));
  portrait(e, d, 'me', d.A, { x: d.x * lean, y: d.y * lean, flash: wind * 0.15, tc: VENOM });
  const from = { x: d.A.x + d.x * 150, y: d.A.y + d.y * 150 };
  if (t < 250) dart(e, { x: from.x - d.x * 30 * wind, y: from.y - d.y * 30 * wind }, d.a, 1.25 * sst(20, 200, t));
  else if (t < STRUCK) {
    const u = (t - 250) / (STRUCK - 250), at = (v: number): Vec => arc(d, from, d.B, v, 46), p = at(u), n = at(u + 0.02);
    trail(e, (v) => at(Math.max(0, u - 0.5 + 0.5 * v)), 16, 20, 0.8, 0.9, 8, 'green');
    dart(e, p, Math.atan2(n.y - p.y, n.x - p.x), 1.5);
  } else if (b < 0) {
    const c = t - STRUCK, r = 120 + beat * 60;
    dart(e, { x: w.x - d.x * 48, y: w.y - d.y * 48 }, d.a + Math.sin(c * 0.05) * 0.1 * Math.exp(-c * 0.007), 1.15 * (1 - sst(700, 1000, t)));
    e.q(K.GLOW, w.x, w.y, r, r, 0, 0.7, 0.35 + beat * 0.4 + swell * 0.4, 1);
  }

  crown(e, t - STRUCK, w.x, w.y, 95, { sd: 5, n: 8, drops: 8, dur: 420, dir: d.a });
  if (b < 0) for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = (30 + 80 * R(i, 4)) * q.reach * spread;
    e.blob(w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, (7 + 9 * R(i, 8)) * spread * (1 + beat * 0.5 + swell * 1.1), { hot: 0.3 + beat * 0.4 });
  }
  e.pour('venom', 1, t);
  q.beats.forEach((x, i) => {
    e.use('green');
    ring(e, t - x, w.x, w.y, 240 + i * 60, 420, { r0: 110, al: 0.7, w: 0.1 });
    if (q.n > 3) whips(e, t - x, w.x, w.y, 210 + i * 130, 8, { dur: i ? 400 : 330, pull: 1, sd: 90 + i, r0: 100 });
  });
  burst(e, b, d.B, q);
}
