/**
 * WHERE A MINION JUST PLAYED CAME DOWN (R-FX-PICKED-UP-01, owner 2026-12-30: "is it possible to have the effect that lands play on
 * the spot it landed? even if the sell window happened earlier than the landing?"). A minion can be in the player's hand again while
 * its landing dust, its Shout's burst and whatever else its play shows on it are still to come or still playing. For that long they
 * belong to the spot, not to the card: `freeFall.ts` notes it as the drop starts, and whoever draws on a card that is `dragsrc`
 * (`cardFollow.ts`, `moveFx.ts`, the cues' `measure`) asks here first. Screen px, and it never moves.
 */
export interface LandingSpot { /** The middle of the card in its slot. */ x: number; y: number; /** The middle of its frame. */ fx: number; fy: number }
/** How long after its on-play moment a minion's effects still belong to the spot. Longer than any single one plays. */
export const SPOT_MS = 1500;

const spots = new Map<string, LandingSpot & { until: number }>();
export function noteLandingSpot(uid: string, at: LandingSpot, playMs: number): void {
  const now = performance.now();
  for (const [u, s] of spots) if (s.until <= now) spots.delete(u);
  spots.set(uid, { ...at, until: now + playMs + SPOT_MS });
}
/** The spot of a minion played a moment ago, or null. */
export function landingSpotOf(uid: string | null | undefined): LandingSpot | null {
  const s = uid ? spots.get(uid) : undefined;
  return s && s.until > performance.now() ? s : null;
}
/** The same, only once that minion is no longer standing there: it was picked up again, or it has left the board. */
export function leftSpotOf(uid: string | null | undefined, card: Element | null): LandingSpot | null {
  return !card || card.classList.contains('dragsrc') ? landingSpotOf(uid) : null;
}
/** How far a card's measured place is from where it came down (0, 0 for every card but one just played and picked up again): its
 *  emptied slot slides as the row closes up or makes room, and an effect that reads the slot's box must not start from there. */
export function offSpot(el: Element): { x: number; y: number } {
  const card = el.closest<HTMLElement>('.dragsrc') ?? el.querySelector<HTMLElement>('.dragsrc'), at = card ? landingSpotOf(card.dataset.uid) : null;
  if (!card || !at) return { x: 0, y: 0 };
  const r = card.getBoundingClientRect();
  return { x: at.x - (r.left + r.width / 2), y: at.y - (r.top + r.height / 2) };
}
/** `getBoundingClientRect`, for an effect that leaves a card or lands on it: a card in the hand again answers the spot it came down on. */
export function standingRect(el: Element): DOMRect {
  const r = el.getBoundingClientRect(), d = offSpot(el);
  return d.x === 0 && d.y === 0 ? r : new DOMRect(r.left + d.x, r.top + d.y, r.width, r.height);
}
export function forgetLandingSpots(): void { spots.clear(); }
