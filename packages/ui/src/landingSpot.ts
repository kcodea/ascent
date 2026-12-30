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
export function forgetLandingSpots(): void { spots.clear(); }
