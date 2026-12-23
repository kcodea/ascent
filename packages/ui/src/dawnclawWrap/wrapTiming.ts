import { isCardOrFork } from '@game/core';
/** Dawnclaw's Wrapped in Sound (R-DAWNCLAW-WRAP-01): what the clocks need to know, with nothing drawn behind it. ms at 1x. */

/** The one card this belongs to. */
export const DAWNCLAW_ID = 'b2_dawnclaw';
/** Dawnclaw or its Season 1 fork (`s6_b2_dawnclaw`): every wrap check asks this, never `=== DAWNCLAW_ID` (R-S6-FORK-BASE-01). */
export const isDawnclaw = (cardId: string | null | undefined): boolean => isCardOrFork(cardId, DAWNCLAW_ID);

/**
 * One call, from the moment it starts: the purple Echo skull bursting, a Sylus ring closing, or (the card is still on the board)
 * the card lighting up. `call`: the beak glows and the waves leave. `ringed`: they have curled round both neighbours. `hit`: the
 * rings tighten, both neighbours flash and both Shout. `again`: a Gilded Dawnclaw's second call starts this long after the first.
 * `fade`: the light is gone this long after the last hit.
 */
export const WRAP = { call: 90, ringed: 280, hit: 320, again: 480, fade: 420 } as const;

/** How long a play with `calls` calls lasts. */
export const wrapEndMs = (calls: number): number => Math.max(0, calls - 1) * WRAP.again + WRAP.hit + WRAP.fade;
