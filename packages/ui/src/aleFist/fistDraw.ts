/**
 * REINFORCING ALE, "FIST ON THE TABLE", the picture (R-FX-REINFORCING-ALE-01). Owner 2026-12-27: *"love fist on the table"*.
 *
 * White froth and a little blue spray pop where the Ale was cast. The gauntlet from its mug swings up toward you and bangs down on the
 * table; a blue ring and a small spray roll out, and the gauntlet breaks into blue mist. The new minion's card jumps up from that spot
 * (`handFlight.ts`).
 *
 * A pure function of time (ms from the cast, at 1x). Units: a minion is 190 wide, as in every sketch.
 */
import type { SignBuf } from '../aleSigns/signMesh';
import { type FireBuf, type Fuel, K, R, type Ramp, RAMP_STEP } from '../felFire/fireMesh';
import { smokeRingKind, smokeSheet } from '../felFire/smokeRing';
import { eIn, eOut, glow, lerp, seg, sst, TAU } from '../overflow/strokes';
import { FIST } from './fistPlan';

const BLUE: Ramp = ['#0b1a5a', '#2c56dc', '#6d8cff', '#b9d6ff', '#ffffff'];
const FOAM: Ramp = ['#b07a3c', '#ecd0a0', '#fff2d8', '#fffaf0', '#ffffff'];
const SRING = 20;
export const FIST_FUEL: Fuel = { ramp: BLUE, ramps: [BLUE, FOAM], dark: 'vec3(.05, .025, .03)', smoky: true, own: smokeRingKind(SRING) };
export const FIST_RAMP = BLUE;

/** White beads thrown out of the mug, slowing down, each one popping. */
function froth(e: FireBuf, b: number, x: number, y: number, n: number, sd: number): void {
  for (let k = 0; k < n; k++) {
    const p = b / (430 * (0.5 + 0.6 * R(k, sd)));
    if (p < 0 || p >= 1) continue;
    const a = ((k + R(k, sd + 1)) / n) * TAU, d = 74 * eOut(p) * (0.25 + 0.9 * R(k, sd + 2)), r = (3 + 6.5 * R(k, sd + 3)) * sst(0, 0.12, p) * (1 + 0.35 * sst(0.8, 1, p)), al = 1 - sst(0.78, 1, p);
    const bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d;
    e.q(K.GLOW, bx, by, r * 1.9, r * 1.9, 0, 0.92, 0.75 * al, 0.25, RAMP_STEP);
    e.q(K.GLOW, bx, by, r, r, 0, 1, al, 0.15, RAMP_STEP);
  }
}
function spray(e: FireBuf, b: number, x: number, y: number, n: number, sd: number, far: number): void {
  for (let k = 0; k < n; k++) {
    const p = b / (430 * (0.55 + 0.6 * R(k, sd)));
    if (p < 0 || p >= 1) continue;
    const a = ((k + R(k, sd + 1)) / n) * TAU, d = far * eOut(p) * (0.3 + 0.8 * R(k, sd + 2)), z = (2 + 2.6 * R(k, sd + 3)) * (1 - 0.5 * p), v = 1 - p;
    e.q(K.SPARK, x + Math.cos(a) * d, y + Math.sin(a) * d, z * 1.8 + 16 * v * v, z, a, 0.55 + 0.4 * R(k, sd + 4), 1 - sst(0.55, 1, p), 0.35, k);
  }
}

/** The gauntlet on its way down: how big, how far up, how much of it is there. */
export function slamPose(t: number): { size: number; lift: number; alpha: number } {
  const u = eIn(seg(t, FIST.up, FIST.slam));
  return { size: 150 * lerp(1.75, 1, u), lift: 1 - u, alpha: sst(FIST.up, FIST.up + 50, t) };
}

/** One cast at `t`. `air`: the gauntlet while it is up, over the minions. `table`: the gauntlet on the table, and `under`: all the light,
 *  both behind them. */
export function drawFist(air: SignBuf, table: SignBuf, under: FireBuf, t: number, x: number, y: number, seed: number, lite = false): void {
  if (t < 0 || t > FIST.end) return;
  const b = t - FIST.slam, some = lite ? 0.5 : 1;
  froth(under, t, x, y, Math.round(16 * some), 9 + seed);
  spray(under, t, x, y, Math.round(14 * some), 5 + seed, 150);
  if (b < 0) {
    const { size, lift, alpha } = slamPose(t);
    if (alpha <= 0) return;
    glow(under, x, y, size * 0.62, 0.42, 0.35 * alpha);
    air.sign('fist', x, y, size, t, { alpha, sx: 1, rot: -0.35 * lift, drift: 0.16 });
    return;
  }
  if (b < 260) {
    const alpha = 1 - sst(120, 260, b), size = 150 * (1 - 0.06 * Math.exp(-b * 0.02));
    glow(under, x, y, size * 0.62, 0.42, 0.35 * alpha);
    table.sign('fist', x, y, size, t, { alpha, sx: 1, flash: 0.7 * Math.exp(-b * 0.02), mist: sst(20, 200, b), drift: 0.16 });
  }
  if (b < 420) {
    const p = b / 420, u = eOut(p), r = lerp(70, 215, u) * 1.11;
    under.q(K.SHOCK, x, y, r, r, 0, 0.7, 1 - sst(0.4, 1, p), 0.4, 0.3, lerp(0.072, 0.027, u), 0.22, b * 0.0002);
  }
  smokeSheet(under, SRING, x, y, 215, 215, 0.5, 0.7 * (1 - sst(160, 520, b)), 0.3, 0.6 + seed, lerp(0.25, 0.82, eOut(seg(b, 0, 500))), 0.12, sst(60, 500, b));
  spray(under, b, x, y, Math.round(28 * some), 37 + seed, 210);
}

/** The light round a card as it jumps up (`b` ms from its jump), gone before it leaves for the hand. */
export function drawJump(over: FireBuf, b: number, x: number, y: number, w: number): void {
  const a = sst(0, 40, b) * Math.exp(-Math.max(0, b - 40) * 0.009);
  if (a < 0.02) return;
  glow(over, x, y, w * 0.95, 0.5, 0.55 * a, 0.6, w * 1.1);
}
