/**
 * SHOP BUFFS, the sound (R-SHOP-STIR-01): the first one on the concept page, "Soft". `[ms at 1x from the buff, clip, level, rate,
 * seconds into the clip (its first sound), seconds of the clip played (0: to its end)]`. The levels are the page's own: its level
 * times its loudness match (.17 / the clip's loudness) times its final level for the sound (`shop`).
 */
import { POP, TWIN } from './stirTiming';

export type StirCue = readonly [number, string, number, number, number, number];
export const match = (rms: number): number => Math.min(3.2, 0.17 / rms);
const SHOP = 3.11 * 0.62;
/** `evolve-land` is loudest 20 ms in: it starts that much early, so it is loudest as the buff lands. */
const PEAK = 20;
/** In the Shop: a breath of wind as the mist leaves, a soft deep landing at `hit`. */
export const shopStirMix = (hit: number = TWIN.hit): readonly StirCue[] => [
  [0, 'fx/reaping-wind', 0.14 * match(0.14) * SHOP, 1.3, 0.04, 0.4 * 1.3],
  [hit - PEAK / 0.8, 'fx/evolve-land', 0.46 * match(0.59) * SHOP, 0.8, 0, 0],
];

/** NO PILE OF FULL COPIES: a buff heard soon after another is softer, at most `PILE_MAX` in the window, and two in the same moment
 *  (`SAME_MS`) are heard once. Pure: `recent` are the start times (ms) of the ones heard, newest last. */
export const PILE_MS = 600, PILE_MAX = 4, PILE_SOFT = 0.72, SAME_MS = 60;
export function stirLevel(recent: readonly number[], now: number): number {
  const live = recent.filter((t) => now - t < PILE_MS);
  if (live.length && now - live[live.length - 1]! < SAME_MS) return 0;
  return live.length >= PILE_MAX ? 0 : PILE_SOFT ** live.length;
}

/** In a fight: a breath as the mist leaves, a rise under it, the same soft landing. */
export const fightStirMix = (one: boolean): readonly StirCue[] => {
  const g = (one ? 1.96 : 1.87) * 0.62;
  return [
    [0, 'fx/stars-implode', 0.14 * match(0.22) * g, 1.4, 0.64, 0.35 * 1.4],
    [POP.hit - 250, 'fx/rise-wisp', 0.16 * match(0.15) * g, 1, 0.04, 0.5],
    [POP.hit - PEAK / 0.85, 'fx/evolve-land', (one ? 0.34 : 0.42) * match(0.59) * g, 0.85, 0, 0],
  ];
};
