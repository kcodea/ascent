/**
 * LOCK IN, the light the medallion throws, as pure arithmetic (R-MILESTONE-LOCKIN-01). The medallion itself is the real
 * badge (`milestoneCoin.ts`); this draws what surrounds it, in the same painted style as Land Ho and with its shapes.
 *
 *   - `under`: what lies on the table beneath the cards (the shards of both hits, the slap's rings and flecks)
 *   - `over`: what sits right behind the medallion (its glow, one ring per hit, the streaks behind the flying parts)
 *
 * The medallion is drawn above both, so its number is never covered, and no shard crosses another badge's number.
 */
import type { StatKind } from '../choreo/statMilestones';
import { GLOW, LandHoQuads } from './landHoDraw';
import { LOCK_IN_END_MS, LOCK_MS, PARTS_MS, RING_R, SLAP_MS, lockInPose, partAngles, partOut, type LockInLift } from './lockInPose';

const TAU = Math.PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);
function roll(a: number, b: number): number {
  let x = Math.imul((a * 7919 + b * 104729 + 17) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export interface LockInShot extends LockInLift {
  /** The medallion's own clock, ms. The light reads it, so the two never part however long a frame took. */
  t: number;
  /** The medallion's seat on the stage, px. */
  x: number;
  y: number;
  /** The card's size against the authored one. */
  k: number;
  stat: StatKind;
  /** The milestone tier it reached, 2..6: picks the colour and the parts. */
  tier: number;
}

/** The medallion's own colour: 0 is Land Ho's gold, the rest follow it in the shader's table (`primitives/landHo.ts`). */
export function lockInPalette(tier: number): number {
  return tier <= 2 ? 1 : tier === 3 ? 0 : tier === 4 ? 2 : tier === 5 ? 3 : 4;
}

function hoop(q: LandHoQuads, x: number, y: number, r: number, w: number, heat: number, alpha: number, erode: number, seed: number, flow: number): void {
  for (let k = 0; k < 3; k++) {
    const a = (k * TAU) / 3 + seed;
    q.arc(x, y, 1, a, a + TAU / 3 + 0.5, w, heat, alpha, erode, seed * 0.37 + k * 0.17, flow, r, r);
  }
}

/** Write one half of the picture at `t` ms. */
export function writeLockIn(q: LandHoQuads, half: 'over' | 'under', t: number, shot: LockInShot): void {
  q.reset(shot.k, lockInPalette(shot.tier));
  if (t < 0 || t >= LOCK_IN_END_MS || !(shot.k > 0)) return;
  const over = half === 'over';
  const X = shot.x / shot.k;
  const Y = shot.y / shot.k;
  const P = lockInPose(t, shot.stat === 'attack' ? -1 : 1, shot);
  const px = X + P.ox;
  const py = Y + P.oy;
  const r = RING_R * P.s;
  const parts = partAngles(shot.stat, shot.tier);

  // THE PARTS FLY IN: a streak of light behind each one.
  if (over && t > PARTS_MS && t < LOCK_MS) {
    for (let i = 0; i < parts.length; i++) {
      const a = parts[i]!;
      const f = partOut(t, i);
      const al = (1 - smooth(0.8, 1, f)) * smooth(0, 0.12, f);
      const at = r * (1.4 + 2.5 * f);
      const len = r * (1 - smooth(0.5, 1, f)) * (0.3 + f);
      q.leaf(px + Math.cos(a) * at, py + Math.sin(a) * at, a, 2.5 * len, 7.5, 0.7, al, 0, i);
      q.leaf(px + Math.cos(a) * at, py + Math.sin(a) * at, a, 1.6 * len, 3.2, 0.95, al, 0, i);
    }
  }

  // THE LOCK: light pushes out from behind the new medallion.
  const d = t - LOCK_MS;
  if (d >= 0 && d < 330) {
    const k = P.s / 2.2;
    if (over) {
      q.shape(GLOW, px, py, r * 3.1, r * 3.1, 0, 0.62, 0.85 * Math.exp(-d * 0.011), 0.5);
      const u = clamp(d / 300);
      hoop(q, px, py, r * (1.08 + 0.62 * easeOut(u)), 14 * Math.pow(1 - u, 0.8) * k, 0.72, 1 - smooth(0.4, 0.9, u), 0.02 + 0.4 * u, 0.3, d * 0.001);
      if (d < 170) {
        const f = 1 - d / 170;
        for (let i = 0; i < parts.length; i++) q.leaf(px + Math.cos(parts[i]!) * r, py + Math.sin(parts[i]!) * r, parts[i]!, r * 2.2 * f, 9 * f, 0.82, f, 0, i);
      }
    } else {
      for (let z = 0; z < 14; z++) {
        const v = clamp(d / (150 + 130 * roll(z, 31)));
        if (v >= 1) continue;
        const a = ((z + (roll(z, 32) - 0.5) * 0.9) / 14) * TAU;
        const at = r * (0.9 + 0.75 * easeOut(v));
        q.leaf(px + Math.cos(a) * at, py + Math.sin(a) * at, a, r * (0.7 + 1.3 * roll(z, 33)) * (1 - v * 0.6), 7 * (1 - v * 0.6) * k, 0.74, 1 - smooth(0.6, 1, v), roll(z, 34) - 0.5, z);
      }
    }
  }

  // THE SLAP: rings, shards and flecks leave the seat across the table.
  const b = t - SLAP_MS;
  if (b < 0) return;
  if (over) {
    q.shape(GLOW, X, Y, 86, 86, 0, 0.66, 0.75 * Math.exp(-b * 0.02), 0.5);
    const u = clamp(b / 230);
    hoop(q, X, Y, RING_R * (1.15 + 1.1 * easeOut(u)), 7 * Math.pow(1 - u, 0.9), 0.7, 1 - smooth(0.4, 0.9, u), 0.05 + 0.5 * u, 0.2, b * 0.001);
    return;
  }
  q.shape(GLOW, X, Y, 170, 170, 0, 0.6, 0.8 * Math.exp(-b * 0.014), 0.55);
  for (let n = 0; n < 2; n++) {
    const u = clamp((b - n * 55) / (300 + 50 * n));
    if (b < n * 55 || u >= 1) continue;
    hoop(q, X, Y, RING_R * (1.3 + (3.1 - 0.8 * n) * easeOut(u)), (15 - 5 * n) * Math.pow(1 - u, 0.8), 0.7 - 0.1 * u, 1 - smooth(0.35, 0.8, u), 0.02 + 0.45 * u, 0.31 + n * 0.4, b * 0.001);
  }
  for (let z = 0; z < 18; z++) {
    const u = clamp(b / (180 + 190 * roll(z, 41)));
    if (u >= 1) continue;
    const a = ((z + (roll(z, 42) - 0.5) * 1.3) / 18) * TAU;
    const g = Math.pow(roll(z, 43), 1.6);
    const at = RING_R * (0.9 + (0.7 + 1.5 * roll(z, 44)) * easeOut(u));
    q.leaf(X + Math.cos(a) * at, Y + Math.sin(a) * at, a, (26 + 78 * g) * Math.sin(Math.PI * (0.3 + 0.7 * easeOut(u))), (5 + 7 * g) * (1 - 0.7 * u * u), 0.64 + 0.12 * (1 - u), 1 - smooth(0.7, 1, u), (roll(z, 45) - 0.5) * 1.4, z);
  }
  for (let z = 0; z < 12; z++) {
    const u = b / (420 * (0.5 + 0.5 * roll(z, 51)));
    if (u >= 1) continue;
    const a = roll(z, 52) * TAU;
    const at = 34 + 95 * (0.35 + 0.7 * roll(z, 53)) * easeOut(u);
    const w = (6 + 6 * roll(z, 54)) * (1 - u * 0.7);
    q.leaf(X + Math.cos(a) * at, Y + Math.sin(a) * at, a, w * 2, w * 0.36, 0.68, 1 - smooth(0.6, 1, u), 0, z);
  }
}

/** The medallion about to start its light. `playDef` builds a layer inside the call that starts it, so the flight hands
 *  its shot over here and the layer takes it as it is built. The object is shared: the flight may still correct it. */
let handed: LockInShot | null = null;
export function handLockInShot<T>(shot: LockInShot, start: () => T): T {
  handed = shot;
  try { return start(); } finally { handed = null; }
}
export function takeLockInShot(): LockInShot | null {
  const s = handed;
  handed = null;
  return s;
}
