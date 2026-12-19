/** Drakko's Second Beat (R-DRAKKO-BEAT-01): what the beat clocks need to know, with nothing drawn behind it. ms at 1x. */

/**
 * One repeat: his card thumps at 0 and again at `second`, a thin ring closes on the minion whose Shout it is from `close`, and
 * the Shout goes off again at `payout`. `end`: the last of his smoke is gone (it trails off and holds nothing up).
 */
export const BEAT = { second: 115, close: 185, payout: 330, end: 680 } as const;

/** How long the fire before gets to read before his heart beats, where the clock has no length of its own for it. */
export const BEAT_AFTER_MS = 180;
/** From one beat to the next, when they are for different minions' Shouts: the next begins in the last one's tail. */
export const BEAT_STEP_MS = 430;

/** However many Shouts he makes go off again in one Shop action or one End of Turn, together they take no longer than this. */
export const BEATS_MAX_MS = 3000;
/** How much quicker each beat plays (1 = not) when they would naturally take `ms`. */
export const beatSqueeze = (ms: number): number => Math.min(1, Math.max(0.15, BEATS_MAX_MS / Math.max(1, ms)));
