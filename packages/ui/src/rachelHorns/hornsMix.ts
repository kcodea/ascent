/**
 * RAD RACHEL'S LIGHTNING HORNS, the sound (R-RACHEL-HORNS-01): the owner-picked "Electric, softer". Mike: "this effect will be
 * triggering multiple times each combat? So I want to make sure that the sound isn't too grating over time".
 *
 * `[ms at 1x from the play's start, clip, level, rate, seconds into the clip (its first sound), seconds of the clip played (0: to its end)]`. A play starts
 * 75 ms before her effect's moment, so each clip is HEARD where the concept has it: the wind-up at -30, the zap at 80, the hit at 90.
 * The levels are the concept's (its level times its loudness match, .17 / the clip's loudness, times the page's final .458 for this
 * sound), on purpose about 3.5 dB under the game's other new effects. `rr-zap` is the game's own `warhost-zap` with its first crack
 * rounded off and its harsh top turned down (made on the concept page, shipped as it sounds there).
 *
 * In this folder, not in sfx.ts, so a phone decodes these ahead only when Rachel is in play (`CARD_FX_CLIPS`).
 */
export type HornsCue = readonly [number, string, number, number, number, number];
const FINAL = 0.458, match = (rms: number): number => Math.min(3.2, 0.17 / rms);
export const HORNS_FULL: readonly HornsCue[] = [
  [45, 'windup', 0.25 * match(0.1) * FINAL, 1.8, 0.2, 0.12 * 1.8], // from its first sound (0.2 s in), heard at -30: only 0.12 s of it
  [155, 'fx/rr-zap', 0.8 * match(0.42) * FINAL, 1, 0.06, 0],
  [165, 'fx/combo-heavy', 0.12 * match(0.65) * FINAL, 1.1, 0, 0],
];
/** The lightning sent down the line again while her horns are still up (a burst of hits): only the zap, quieter. */
export const HORNS_AGAIN: readonly HornsCue[] = [[155, 'fx/rr-zap', 0.8 * match(0.42) * FINAL * 0.45, 1, 0.06, 0]];

/**
 * NO PILE OF FULL COPIES (owner: not grating over many triggers). Each play heard inside `PILE_MS` of the ones before it is softer
 * (`PILE_SOFT` per play already sounding), at most `PILE_MAX` are heard in that window, and two within `SAME_MS` (two Rachels, or
 * both sides, on one hit) are heard once. Pure: `recent` are the start times (ms) of the plays heard, newest last.
 */
export const PILE_MS = 700, PILE_MAX = 3, PILE_SOFT = 0.7, SAME_MS = 60;
export function pileLevel(recent: readonly number[], now: number): number {
  const live = recent.filter((t) => now - t < PILE_MS);
  if (live.length && now - live[live.length - 1]! < SAME_MS) return 0;
  if (live.length >= PILE_MAX) return 0;
  return PILE_SOFT ** live.length;
}
