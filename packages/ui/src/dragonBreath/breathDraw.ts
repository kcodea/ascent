/**
 * DRAGONFLAME'S BREATH, the picture (R-DRAGONFLAME-BREATH-01). Owner 2026-12-17: *"Use breath for dragon flame, go ahead
 * and build that"*, in the white gold he locked the day before.
 *
 * One short breath of fire washes over the buffed minion, from its own side of the table toward the far side. The stats go
 * up as it passes, one ring leaves the card, and both numbers ring.
 *
 * A pure function of time: the same `t` always fills the same pictures. THE TABLE RULE: minions lie flat and the camera
 * looks straight down, so the fire sweeps ACROSS the card and the ring pulses out from its rim.
 *
 * Units: card units, a minion is 190 wide (`BREATH_CARD_W`); the layer is scaled to the real size on screen.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';

const TAU = Math.PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;

/** In ms at 1x: the fire is over the card and THE STATS GO UP (`land`); the last mote is gone (`end`). `again` = how far
 *  apart two breaths on the same minion start at the least. */
export const BREATH = { land: 200, end: 860, again: 90 } as const;
export const BREATH_CARD_W = 190;
/** The card's rim, and where its two numbers sit. */
const RX = 90;
const RY = 108;
const NUM_X = 66;
const NUM_Y = 82;
const LICKS = 54;

/** One breath: the card's middle, which way the fire runs (-1 up the screen, +1 down), when it starts, and its variety. */
export interface Breath { x: number; y: number; dir: 1 | -1; from: number; seed: number }

/** The card's size as the breath passes: a small press, then it settles. `b` = ms since the landing. */
export const breathKick = (b: number): number => (b < 0 ? 1 : 1 - 0.1 * Math.exp(-b * 0.012) * Math.cos(b * 0.021));

/** `t` = the play's clock. Fire and numbers go in front of the minions, the light and the ring behind them. */
export function drawBreath(over: FireBuf, under: FireBuf, t: number, T: Breath): void {
  const a = t - T.from, b = a - BREATH.land;
  if (a < 0 || a > BREATH.end) return;
  for (let z = 0; z < LICKS; z++) {
    const p = (a - R(z, 3) * 130) / (190 + 90 * R(z, 4));
    if (p <= 0 || p >= 1) continue;
    const side = R(z, 5) * 2 - 1;
    const x = T.x + side * (40 + 62 * p) * (1 + 0.15 * Math.sin(p * 5 + z));
    const y = T.y - T.dir * 175 + T.dir * 390 * eOut(p) * (0.85 + 0.3 * R(z, 6));
    const turn = (T.dir * Math.PI) / 2 - side * 0.35 * T.dir, len = (74 + 52 * R(z, 7)) * (1 - 0.35 * p) * sst(0, 0.1, p);
    over.q(K.TONGUE, x + Math.cos(turn) * len * 0.42, y + Math.sin(turn) * len * 0.42, len * 0.5, len, turn + Math.PI / 2,
      1 - 0.5 * p, 0.95 * (1 - sst(0.7, 1, p)), 0.1, z + T.seed * 7, 0.03 + 0.72 * p, 1, t * 0.003 + z);
  }
  over.q(K.GLOW, T.x, T.y - T.dir * 40, 150, 210, 0, 0.55, 0.5 * sst(0, 120, a) * (1 - sst(150, 330, a)), 0.85);
  if (b < 0) return;
  // The landing: the card glows, one ring leaves the rim, both numbers ring, a few motes drift off.
  over.q(K.GLOW, T.x, T.y, 112, 132, 0, 0.95, 0.5 * Math.exp(-b * 0.02), 0.85);
  over.q(K.GLOW, T.x, T.y, 150, 175, 0, 0.5, 0.34 * Math.exp(-b * 0.011), 0.85);
  const u = b / 280;
  if (u < 1) {
    const r = lerp(0.95, 1.4, eOut(u)) * 1.22;
    under.q(K.RING, T.x, T.y, RX * r, RY * r, 0, 0.66, 0.8 * (1 - sst(0.35, 1, eOut(u) * 0.6 + u * 0.4)), 0.5, 5 + T.seed, 0.1, 0.3, b * 0.0005);
  }
  const n = b / 210;
  if (n < 1) for (const s of [-1, 1]) over.q(K.RING, T.x + s * NUM_X, T.y + NUM_Y, 30 + 22 * eOut(n), 30 + 22 * eOut(n), 0, 1, 1 - n, 0.4, T.seed + s, 0.14, 0.2, 0);
  for (let k = 0; k < 6; k++) {
    const p = (b - R(k, 61 + T.seed) * 120) / (540 * (0.5 + 0.5 * R(k, 60 + T.seed)));
    if (p <= 0 || p >= 1) continue;
    const an = R(k, 62 + T.seed) * TAU, far = 0.8, go = 55 * eOut(p) * (0.4 + 0.8 * R(k, 64 + T.seed)), z = (2 + 2.4 * R(k, 65 + T.seed)) * (1 - p * 0.5);
    const x = T.x + Math.cos(an) * (RX * far + go), y = T.y + Math.sin(an) * (RY * far + go);
    over.q(K.GLOW, x, y, z * 3.4, z * 3.4, 0, 0.55, 0.5 * (1 - p), 1, k);
    over.q(K.GLOW, x, y, z * 1.5, z * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5, k);
  }
}
