/**
 * WAKING RIFT'S STARFALL, the picture (R-WAKING-RIFT-STARFALL-01). Owner 2026-12-17: *"Startfall looks good, build that"*.
 *
 * A blue rift star drops out of the air onto each minion and slams into the card, one after another down the row. Then a
 * bigger gold star drops on each for the second +5/+5. Two impacts you can count.
 *
 * A pure function of time: the same `t` always fills the same pictures. THE TABLE RULE: minions lie flat and the camera
 * looks straight down, so a star that is "up" is bigger with a shadow under it, and its ring pulses out from the rim.
 *
 * Units: card units, a minion is 190 wide (`STAR_CARD_W`); the layer is scaled to the real size on screen.
 */
import { type FireBuf, K } from '../felFire/fireMesh';

const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;

/** In ms at 1x: the first star lands and THE STATS START UP (`land`), the next minion's lands `step` later, the gold star
 *  follows the blue by `again`, and the last light is gone `tail` after a landing. */
export const STAR = { land: 180, step: 40, again: 300, tail: 300 } as const;
export const STAR_CARD_W = 190;
const RX = 90;
const RY = 108;
const NUM_X = 66;
const NUM_Y = 82;
/** Where the two colours sit on the rift's ramp. */
const BLUE = 0.45;
const GOLD = 0.84;

/** One cast: when it starts, and every minion a star lands on, in row order. */
export interface StarCast { from: number; targets: ReadonlyArray<{ x: number; y: number }> }

/** When star `k` (0 blue, 1 gold) lands on the minion at place `j`, in ms after the cast starts. */
export const starLandsAt = (j: number, k: number): number => STAR.land + j * STAR.step + k * STAR.again;
/** How long a cast on `n` minions lasts. */
export const starEnd = (n: number): number => starLandsAt(Math.max(0, n - 1), 1) + STAR.tail;

/** The card's size as a star hits it: pressed down, then it springs back. `b` = ms since the landing. */
export const starKick = (b: number): number => (b < 0 ? 1 : 1 - 0.09 * Math.exp(-b * 0.02) + 0.11 * Math.exp(-b * 0.011) * Math.sin(b * 0.02));

/** `t` = the play's clock. The falling star and the numbers go in front of the minions; its shadow, the flash and the ring behind. */
export function drawStars(over: FireBuf, under: FireBuf, t: number, C: StarCast): void {
  const a0 = t - C.from;
  if (a0 < 0 || a0 > starEnd(C.targets.length)) return;
  for (let j = 0; j < C.targets.length; j++) {
    const T = C.targets[j]!;
    for (let k = 0; k < 2; k++) {
      const b = a0 - starLandsAt(j, k), a = b + STAR.land, heat = k ? GOLD : BLUE, big = k ? 1.3 : 1;
      if (a < 0 || b > STAR.tail) continue;
      if (b < 0) {
        // Falling: it starts big and far off, and shrinks onto the card as its shadow closes in under it.
        const u = a / STAR.land, f = u * u * u, z = lerp(330, 120, f) * big, on = 0.8 * sst(0, 0.35, u);
        under.q(K.DARK, T.x + lerp(70, 8, f), T.y + lerp(100, 10, f), lerp(170, 95, f), lerp(190, 112, f), 0, 0, 0.4 * u, 0);
        over.q(K.STAR, T.x, T.y, z, z, Math.PI / 4 + (1 - f) * 1.4, heat, on, 0.4, 1);
        over.q(K.STAR, T.x, T.y, z * 0.45, z * 0.45, (1 - f) * 1.4, k ? GOLD : 0.6, on, 0.45, 1);
        continue;
      }
      // The hit: a flash behind the card, one ring off its rim, four streaks from its corners, and both numbers ring.
      const u = b / STAR.tail, e = eOut(u), z = (210 + 120 * e) * big;
      under.q(K.STAR, T.x, T.y, z, z, Math.PI / 4, heat, 0.8 * (1 - u), 0.45, 1);
      under.q(K.RING, T.x, T.y, RX * (1.1 + 0.7 * e) * big, RY * (1.1 + 0.7 * e) * big, 0, heat, 1 - u, 0.5, j + k, 0.09, 0.1, 0);
      for (let s = 0; s < 4; s++) {
        const an = Math.PI / 4 + (s * Math.PI) / 2, far = 1.15 + 0.5 * e;
        under.q(K.SPARK, T.x + Math.cos(an) * RX * far, T.y + Math.sin(an) * RY * far, (90 + 60 * e) * big, 9 * (1 - u) + 2, an, heat, 1 - u, 0.75, s + j);
      }
      const q = b / 230;
      if (q < 1) for (const m of [-1, 1]) over.q(K.RING, T.x + m * NUM_X, T.y + NUM_Y, 28 + 26 * eOut(q), 28 + 26 * eOut(q), 0, 1, 1 - q, 0.4, j + k + m, 0.14, 0.2, 0);
    }
  }
}
