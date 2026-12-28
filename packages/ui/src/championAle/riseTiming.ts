/** WHEN CHAMPION'S ALE LIFTS ITS MINION, and how far (R-FX-CHAMPION-ALE-01). Pure. */
import { isCardOrFork } from '@game/core';
import { recastLandMs } from '../multicast/dropDraw';
import { eIn, eIO, lerp, seg, sst } from '../tribeBuff/tribeKit';

/** The Ale, or a season's own copy of it. */
export const isChampionsAle = (spellId: string | null | undefined): boolean => isCardOrFork(spellId, 'wo_champion');

/** ms at 1x from the cast. `hit`: the card comes down, and its number goes up. */
export const RISE = { arrive: 180, open: 170, opened: 290, up: 200, top: 350, fall: 390, hit: 460, end: 1050 } as const;
/** How much closer to you the card comes, and how hard it lands. */
const LIFT = 0.18, PUNCH = 0.13;
/** The card has settled this long after it lands. */
const SETTLE = 460;

/** How high the card is, 0 to 1, `t` ms into a cast. */
export const liftAt = (t: number): number => eIO(seg(t, RISE.up, RISE.top)) * (1 - eIn(seg(t, RISE.fall, RISE.hit)));
const landScale = (b: number): number => (b < 0 || b >= SETTLE ? 1 : 1 - PUNCH * Math.exp(-b * 0.0115) * Math.cos(b * 0.021) * (1 - sst(SETTLE - 100, SETTLE, b)));

/** The card under every cast on it, each begun at one of `casts`: the highest lift, and every landing. Never more than one lift high,
 *  and its own size again once the last has settled. */
export function cardScale(t: number, casts: readonly number[]): number {
  let up = 0, land = 1;
  for (const at of casts) { up = Math.max(up, liftAt(t - at)); land *= landScale(t - at - RISE.hit); }
  return (1 + LIFT * up) * land;
}
export const cardLift = (t: number, casts: readonly number[]): number => casts.reduce((n, at) => Math.max(n, liftAt(t - at)), 0);
export const stillAt = (casts: readonly number[]): number => Math.max(...casts) + RISE.hit + SETTLE;

/** The card's own white heat, `b` ms after it lands, and the step of the purple it cools through (4 white, 1 deep). */
export const heatAt = (b: number): number => (b < 0 || b > 400 ? 0 : 0.475 * (b < 50 ? 1 : Math.exp(-(b - 50) * 0.017)));
export const heatTint = (b: number): number => lerp(4, 1.3, sst(35, 120, b));

/** How long a number takes to change on the hit: it goes up in one knock, it does not count up. */
export const KNOCK_MS = 1;

/** When each of `n` casts begins (ms at 1x). `dropped`: in the Shop, where each extra cast comes down as a copy first. */
export const castStarts = (n: number, dropped: boolean, lead = 0): number[] => Array.from({ length: Math.max(1, Math.floor(n)) }, (_, i) => lead + (i > 0 ? recastLandMs(i, dropped) : 0));
