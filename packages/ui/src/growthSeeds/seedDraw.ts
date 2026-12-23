/**
 * GROWTH'S SEEDS, the picture (R-GROWTH-SEEDS-01). Owner 2026-12-17: *"Seeds is cool for growth"*, then *"make the seeds
 * inception point be the source"* and *"Build the growth animation"*.
 *
 * A handful of glowing seeds leaves whatever cast Growth (the spot the player let go of the card, the minion, the rune).
 * Two fly to every minion on that side, one into its Attack and one into its Health, and the numbers go up as they land.
 *
 * A pure function of time: the same `t` always fills the same pictures. THE TABLE RULE: minions lie flat and the camera
 * looks straight down, so the seeds travel across the table and the ring pulses out from the rim.
 *
 * Units: card units, a minion is 190 wide (`SEED_CARD_W`); the layer is scaled to the real size on screen.
 */
import { isCardOrFork } from '@game/core';
import { type FireBuf, K, R, type StripPoint } from '../felFire/fireMesh';

/** Growth or its Season 1 fork (`s6_growth`): every seed check asks this, never `=== 'growth'` (R-S6-FORK-BASE-01). */
export const isGrowth = (spellId: string | null | undefined): boolean => isCardOrFork(spellId, 'growth');

const TAU = Math.PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;

/** In ms at 1x: the seeds leave the source (`throw`), they land and THE STATS GO UP (`land`), the last leaf is gone (`end`). */
/** `again`: how long after one throw the next leaves the same source, when a spell is cast more than once in one moment
 *  (Sparkscale beside Queen Morro, a Gilded caster). Far enough apart that each throw has its own landing and its own number
 *  (owner 2026-12-18: "they both fire immediately where id rather it be slightly separated"). */
export const SEED = { throw: 80, land: 330, end: 800, again: 300 } as const;
export const SEED_CARD_W = 190;
const RX = 90;
const RY = 108;
const NUM_X = 66;
const NUM_Y = 82;
const TAIL = 13;

/** One cast: where the seeds leave from, when, which way the paths bow (0 = straight out), and every minion they land on. */
export interface SeedCast { x: number; y: number; from: number; seed: number; bow: number; targets: ReadonlyArray<{ x: number; y: number }> }

/** The card's size as its seeds land: it jumps up a size and settles. `b` = ms since the landing. */
export const seedKick = (b: number): number => (b < 0 ? 1 : 1 + 0.15 * Math.exp(-b * 0.01) * Math.cos(b * 0.018));

const halo: StripPoint[] = Array.from({ length: TAIL }, () => [0, 0, 0, 0, 0, 0, 0]);
const core: StripPoint[] = Array.from({ length: TAIL }, () => [0, 0, 0, 0, 0, 0, 0]);

/** `t` = the play's clock. Seeds and numbers go in front of the minions, the ring behind them. */
export function drawSeeds(over: FireBuf, under: FireBuf, t: number, C: SeedCast): void {
  const a = t - C.from, b = a - SEED.land;
  if (a < 0 || a > SEED.end) return;
  // The source opens: a small burst where the cast came from.
  if (a < 340) {
    const u = a / 340, z = eOut(u);
    over.q(K.GLOW, C.x, C.y, 130 * z, 130 * z, 0, 0.55, (1 - u) * 0.8, 0.8);
    over.q(K.STAR, C.x, C.y, 150 * z, 150 * z, a * 0.004, 0.8, (1 - u) * 0.8, 0.6, 1);
  }
  const f = a - SEED.throw, flight = SEED.land - SEED.throw;
  for (let i = 0; i < C.targets.length; i++) {
    const T = C.targets[i]!, sd = i + C.seed * 5;
    for (const m of [-1, 1]) {
      const bx = T.x + m * NUM_X, by = T.y + NUM_Y;
      if (f > 0 && f < flight) {
        // A seed in flight: a short tail of light with a bright head, on a curved path from the source to the number.
        const cx = (C.x + bx) / 2 + m * 130, cy = (C.y + by) / 2 + (C.y - by) * 0.25 + C.bow, u = f / flight;
        let hx = 0, hy = 0;
        for (let q = 0; q < TAIL; q++) {
          const w = q / (TAIL - 1), v = Math.max(0, u - 0.3 * (1 - w)), e = v * v * (3 - 2 * v), o = 1 - e;
          hx = o * o * C.x + 2 * o * e * cx + e * e * bx;
          hy = o * o * C.y + 2 * o * e * cy + e * e * by;
          const h = halo[q]!, c = core[q]!, wd = 1.5 + 7 * w;
          h[0] = c[0] = hx; h[1] = c[1] = hy; h[6] = c[6] = w;
          h[2] = wd * 2.6; h[3] = 0.45; h[4] = 0.5; h[5] = 0;
          c[2] = wd; c[3] = 0.5 + 0.35 * w; c[4] = 1; c[5] = -0.2;
        }
        over.strip(halo, TAIL, sd + m, 1, 0, 0.7);
        over.strip(core, TAIL, sd + m * 2, 0.8, 0, 0.9);
        over.q(K.GLOW, hx, hy, 30, 30, 0, 0.8, 0.9, 0.7);
        over.q(K.STAR, hx, hy, 30, 30, f * 0.02, 0.85, 1, 0.6, 1);
      }
      if (b >= 0 && b < 260) {
        // The seed plants itself in the number.
        const u = b / 260, z = 84 * (1 - u * 0.5), r = 30 + 34 * eOut(u);
        over.q(K.STAR, bx, by, z, z, Math.PI / 4, 0.82, (1 - u) * 0.8, 0.6, 1);
        over.q(K.RING, bx, by, r, r, 0, 0.8, 1 - u, 0.4, sd + m, 0.14, 0.2, 0);
      }
    }
    if (b < 0) continue;
    // The landing: one ring leaves the rim and a few leaves spin off.
    const u = b / 330;
    if (u < 1) {
      const r = lerp(1, 1.42, eOut(u)) * 1.22;
      under.q(K.RING, T.x, T.y, RX * r, RY * r, 0, 0.7, (1 - sst(0.3, 1, u)) * 0.6, 0.45, 5 + sd, 0.09, 0.1, 0);
    }
    for (let z = 0; z < 4; z++) {
      const p = b / (380 + 200 * R(z, 70 + sd));
      if (p >= 1) continue;
      const an = R(z, 71 + sd) * TAU, far = 1 + 0.7 * eOut(p) * (0.5 + 0.7 * R(z, 72 + sd));
      const x = T.x + Math.cos(an) * RX * far, y = T.y + Math.sin(an) * RY * far;
      const turn = an + 2.4 * p + R(z, 73) * 3, len = (22 + 14 * R(z, 74 + sd)) * (1 - 0.4 * p);
      over.q(K.TONGUE, x + Math.cos(turn) * len * 0.42, y + Math.sin(turn) * len * 0.42, len * 0.62, len, turn + Math.PI / 2,
        0.75, sst(1, 0.55, p), 0.1, z + sd, 0.05 + 0.3 * p, 1, z);
    }
  }
}
