/** Shop buffs (R-SHOP-STIR-01): what the numbers, the beats and the sounds need to know, with nothing drawn behind it.
 *  All ms at 1x. */

/** Two Tendrils (one Shop minion): they leave, are round it by `round`, land at `hit`. */
export const TWIN = { round: 425, hit: 460, end: 1130 } as const;
/** A Pair for Each (the whole Shop): from the middle out, `near` plus `spread` per unit from the Shop's middle. */
export const PAIRS = { near: 435, spread: 0.1, end: 720 } as const;
/** Repeats of one buff (a Gilded giver, Drakko, a second cast) play over each other, this far apart at most. */
export const STIR_REPEAT_MS = 170;
/** …and a long run of them still starts within this. */
export const STIR_REPEATS_MAX_MS = 680;
/** How far apart `n` repeats start. */
export const repeatGap = (n: number): number => (n > 1 ? Math.min(STIR_REPEAT_MS, STIR_REPEATS_MAX_MS / (n - 1)) : 0);

/** When a minion `dx` (units, a card's frame is 190) from the Shop's middle is struck. */
export const pairHitAt = (dx: number): number => PAIRS.near + Math.abs(dx) * PAIRS.spread;
