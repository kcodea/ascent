/**
 * GRAVE CALL, "SOUL RIP" (2026-12-30): teal tendrils hook the enemy's soul, drag a ghost of their own portrait out across the
 * table, and let it snap back into them. The bigger the hit, the more tendrils and the further it is dragged (to the middle of
 * the table at Tier 4).
 *
 * Ported as it was from the concept the owner picked (concept F). Pure function of time: `draw(list, t)`.
 */
import type { PaintTiming } from '../heroAttack/paint/paintConfig';
import type { PaintSound } from '../heroAttack/paint/paintedAttack';
import { K, type PaintList, type Rgb, type StripPoint } from '../heroAttack/paint/paintList';
import { R, TAU, bump, clamp, in3, io, lerp, mixP, out3, sst, type Vec } from '../heroAttack/paint/paintMath';
import { hurt, portrait, ring, shadow, sparks, type TierBase, type World } from '../heroAttack/paint/paintPieces';

const TEAL: Rgb = [0.13, 0.72, 0.66];
const HIT = 1800, SNAP = 1580;

/** `drag`: how far across the table the soul is pulled (0..1). */
export interface SoulTier extends PaintTiming { drag: number; tendrils: number }
/** How long it runs on after the blow. */
export const SOUL_AFTER = 1200;
export const SOUL_TIERS: readonly [SoulTier, SoulTier, SoulTier, SoulTier] = [
  { hit: HIT, ts: 0.52, drag: 0.17, tendrils: 2 }, { hit: HIT, ts: 0.68, drag: 0.28, tendrils: 3 },
  { hit: HIT, ts: 0.85, drag: 0.39, tendrils: 5 }, { hit: HIT, ts: 1, drag: 0.5, tendrils: 7 },
];

export const soulSounds = (): PaintSound[] => [
  [0, 'fx/ancient-tendril-death-launch', 0.8, 1, 1.4], [420, 'fx/rise-wisp', 1], [560, 'fx/reaping-drain', 0.7],
  [1100, 'fx/wrestle-rope', 0.8, 0.6, undefined, 3], [1560, 'fx/whoosh-03', 0.8, 1.3],
  [HIT, 'fx/ancient-tendril-death-hit', 1], [HIT, 'fx/heavy-rock-impact', 0.5, 1, 1, 3],
];

/** Thin curls of soul light thrown out and fading. */
function wisps(e: PaintList, b: number, x: number, y: number, n: number, r: number): void {
  const life = 1200, sd = 41, len = 0.22;
  if (b < 0 || b > life * 1.3) return;
  e.use('teal');
  for (let i = 0; i < n; i++) {
    const l = life * (0.6 + 0.7 * R(i, sd));
    if (b > l) continue;
    const u = b / l, a0 = R(i, sd + 1) * TAU, tw = (R(i, sd + 2) - 0.5) * 5, pts: StripPoint[] = [];
    for (let k = 0; k <= 10; k++) {
      const q = out3(Math.max(0, u - len + (len * k) / 10)), a = a0 + tw * q, D = r * (0.25 + q * (0.6 + R(i, sd + 3)));
      pts.push([x + Math.cos(a) * D, y + Math.sin(a) * D, (5 + 13 * R(i, sd + 4)) * Math.sin(((Math.PI * k) / 10) * 0.92 + 0.12), 0.5 + (0.4 * k) / 10, (1 - u) * 0.85 * sst(0, 0.1, u), 0.15 + u * 0.35]);
    }
    e.strip(pts, i + sd, 1.4, b * 0.0004, 0);
  }
}

export function drawSoulRip(e: PaintList, t: number, d: World, q: SoulTier & TierBase): void {
  const b = t - HIT, reach = out3((t - 80) / 360), grab = t > 440, face = d.B.art * 2;
  const snapped = (x: number): number => q.drag * (1 - in3((x - SNAP) / (HIT - SNAP)));
  let pull = 0;
  if (t > 440 && t < SNAP) { const u = (t - 440) / 1140; pull = q.drag * io(Math.min(1, u * 1.05)) + 0.022 * q.k * Math.sin(t * 0.05) * sst(0.5, 1, u); }
  else if (t >= SNAP && b < 0) pull = snapped(t);

  const F = hurt(d, t, [], HIT, 1.4 * q.k);
  if (grab && b < 0) { F.x -= d.x * pull * 50; F.y -= d.y * pull * 50; }
  portrait(e, d, 'foe', d.B, { ...F, dim: 0.32 * bump(t, 440, 900, HIT, HIT + 30) });
  const along = (z: number): Vec => ({ x: d.B.x - d.x * z * d.L, y: d.B.y - d.y * z * d.L }), G = along(pull), cut = sst(1540, 1600, t);

  // The stretched soul: echoes strung between the body and the ghost, then the ghost itself.
  if (grab && b < 0) {
    e.use('teal');
    for (let i = 0; i < 9; i++) {
      const u = i / 9, p = mixP(d.B, G, u), sway = Math.sin(t * 0.008 + i * 0.9) * 16 * u;
      e.im('foe', p.x + d.nx * sway, p.y + d.ny * sway, face * (1 - 0.1 * u) * (1 + 0.1 * Math.sin(t * 0.012 + i)), { clip: 0.98, ramp: 1, lift: 0.06, al: 0.13 + 0.05 * u, add: true, sq: pull * -0.5, sa: d.a });
    }
    shadow(e, 'disc', G.x, G.y, face, 60, { al: 0.7 * sst(0, 0.12, pull) });
    e.im('foe', G.x, G.y, face * 1.05 * (1 + pull * 0.5), { clip: 0.98, ramp: 0.86, lift: 0.1, al: 0.95 * sst(0, 0.08, pull), sq: -(pull * 0.22 + (t > SNAP ? 0.12 : 0)), sa: d.a, rot: Math.sin(t * 0.05) * 0.1 * pull });
    ring(e, t % 700, G.x, G.y, 220, 700, { r0: 120, al: 0.35 * sst(0, 0.08, pull), w: 0.1 });
    e.q(K.GLOW, G.x, G.y, 210, 210, 0, 0.6, 0.7 * pull, 1);
  }

  if (t > 60 && cut < 1) {
    e.use('teal');
    const to = grab ? G : d.B, N = 26;
    for (let k = 0; k < q.tendrils; k++) {
      const s = ((k / (q.tendrils - 1)) * 2 - 1) * (q.tendrils > 4 ? 1 : 0.6), sway = (46 + Math.abs(s) * 40) * (1 - 0.72 * sst(500, 1300, t)), pts: StripPoint[] = [];
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * reach, p = mixP(d.A, to, u), env = Math.sin(Math.PI * clamp(u * 0.98));
        const w = Math.sin(u * 9 + k * 1.7 - t * 0.009) * sway * env + s * 105 * env * (1 - 0.45 * u) + s * 105 * Math.max(0, u - 0.8);
        pts.push([p.x + d.nx * w, p.y + d.ny * w, (9 + 5 * Math.sin(u * 7 + k + t * 0.01)) * (1 - 0.35 * u) * (1 - cut), 0.55 + 0.35 * u, 0.95, 0.08 + cut * 0.7]);
      }
      e.strip(pts, k + 11, 3, t * 0.001, 0);
      e.strip(pts.map((p) => [p[0], p[1], p[2] * 2.6, p[3] * 0.8, 0.3, p[5]] as const), k + 21, 2, t * 0.0012, 1);
    }
  }
  portrait(e, d, 'me', d.A, { x: -d.x * pull * 46, y: -d.y * pull * 46, rot: -0.06 * pull * d.m, flash: 0.16 * bump(t, 0, 200, 1400, 1700), tc: TEAL });

  if (t > 1560 && b < 0) {
    e.use('teal');
    for (let i = 1; i < 6; i++) { const g = along(snapped(t - i * 14)); e.im('foe', g.x, g.y, face, { clip: 0.98, ramp: 1, al: 0.16 * (1 - i / 7), add: true }); }
  }
  if (b < 0) return;
  const { x, y } = d.B, g = out3(b / 420);
  e.use('teal');
  if (b < 170) e.q(K.STAR, x, y, 350 * q.k, 350 * q.k, 0.7, 1, (1 - b / 170) * 0.3, 1, 6);
  e.im('foe', x, y, face * lerp(1, 1.9, g), { clip: 0.98, ramp: 1, lift: 0.1, al: 0.55 * (1 - clamp(b / 420)), add: true });
  ring(e, b, x, y, 430 * q.k, 520, { al: 0.85 });
  sparks(e, b, x, y, Math.round(30 * q.k), { sp: 1.6 * q.k, sd: 51, life: 520 });
  wisps(e, b, x, y, Math.round(24 * q.k), 340 * q.k);
}
