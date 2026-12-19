/**
 * THE DESTROY BEAT (owner 2026-12-04, R-SHOP-DESTROY-FX-01): "the destroy effect is good but it overlaps with summons
 * etc, where it probably needs a quick beat and little sound effect for it".
 *
 * A friendly minion destroyed in the Shop gets its own short window: the death lands first, and whatever the same
 * moment produced after it (a summon into the freed slot, a Rise, a buff, a card to hand, an Echo's payout) waits for
 * the window to end. ONE number, read by both presentations:
 *
 *   · the compiled beat timeline (`compileTimeline.ts`, End of Turn and the Beat Lab): a beat carrying a board
 *     `cardDestroyed` delivers the destroy first and every other consequence, and every nested reaction, after it;
 *   · the Shop's per-action presentation (`fx/shopDestroyFx.ts` + `Recruit.tsx`): the arrivals, the buff wave and the
 *     withheld numbers of a Shop action that destroyed something start when the window ends.
 *
 * The window is the anticipation (the struck dip) plus the flash and most of the shrink of the pop, so the card has
 * visibly died before anything else moves. Several destroys in one moment stagger by `staggerMs`, one each.
 *
 * PURE: no DOM, no clock.
 */
export const DESTROY_BEAT = {
  /** The window one destroy reserves: the 140 ms struck dip + 220 ms of the 320 ms pop. */
  beatMs: 360,
  /** Between two destroys in one moment (each its own ghost and sound). */
  staggerMs: 110,
} as const;

/** The window `count` destroys reserve: the last one's start + one beat. 0 for none. */
export function destroyWindowMs(count: number): number {
  if (count <= 0) return 0;
  return (count - 1) * DESTROY_BEAT.staggerMs + DESTROY_BEAT.beatMs;
}
