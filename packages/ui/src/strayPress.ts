/**
 * STRAY PRESS (owner 2026-12-17, R-STRAY-PRESS-SELL-01). A mouse button that loses its hold for a moment mid-drag
 * drops the card in hand, then presses again by itself on whatever minion is under the pointer. The same upward flick
 * then carries that minion into the sell zone. A player lost a 525/509 Valyou this way while casting a Golden Ale.
 *
 * The cutoff comes from the 1,372 replays stored that day (46,719 sells): the three accidents pressed again 49 to 60 ms
 * after letting go, and the fastest real sell of a DIFFERENT minion pressed after 113 ms. Fast players do re-press
 * the minion they just played sooner than that (play it, sell it), so the same card is never stray.
 */
export const STRAY_PRESS_MS = 90;

/** The last card let go: its uid and the release event's `timeStamp`. */
export interface LastDrop { uid: string; at: number }

/** Is a press on `uid` at `pressAt` too soon after the last drop to be a new grab? Both times are event `timeStamp`s
 *  (when the input happened), so a busy frame between the two events cannot shorten the gap. */
export function isStrayPress(last: LastDrop | null, uid: string, pressAt: number): boolean {
  if (!last || last.uid === uid) return false;
  const gap = pressAt - last.at;
  return gap >= 0 && gap < STRAY_PRESS_MS;
}
