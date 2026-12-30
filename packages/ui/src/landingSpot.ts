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
/**
 * A MINION THAT WAS SOLD LEAVES ITS EFFECTS BEHIND (R-FX-SOLD-PLAYS-ON-01, owner 2026-12-30: "what is the logic once the minion is sold? does
 * everythign stop immediately? i think we'd want everythign to continue playing out"). What it set off can still have parts to come
 * (a later wave, a second Shout, a beam not yet away), and they look for a card that is no longer there. This is the place they get.
 */
export const SOLD_MS = 8000;
const sold = new Map<string, { x: number; y: number; w: number; h: number; until: number }>();
/** `uid` was sold out of the slot at `at`. One just played answers the spot where it came down instead. */
export function noteSoldSpot(uid: string, at: { x: number; y: number; w: number; h?: number }): void {
  const now = performance.now(), s = spots.get(uid);
  for (const [u, p] of sold) if (p.until <= now) sold.delete(u);
  sold.set(uid, { x: s?.x ?? at.x, y: s?.y ?? at.y, w: at.w, h: at.h ?? at.w * 1.3, until: now + SOLD_MS });
}
/** Where a minion sold a moment ago stood, or null. */
export function soldSpotOf(uid: string | null | undefined): { x: number; y: number; w: number; h: number } | null {
  const p = uid ? sold.get(uid) : undefined;
  return p && p.until > performance.now() ? p : null;
}
/** The box a giver's effect leaves from: the card where it stands (`standingRect`), or where it stood before it was sold. */
export function giverRect(uid: string, el: Element | null): DOMRect | null {
  if (el) return standingRect(el);
  const p = soldSpotOf(uid);
  return p && new DOMRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
}
/** Departures as they were pinned when an action committed, and since then whoever was sold. */
export const leftAt = (pinned: ReadonlyMap<string, { x: number; y: number; w: number }>): { get: (uid: string) => { x: number; y: number; w: number } | undefined } =>
  ({ get: (uid) => soldSpotOf(uid) ?? pinned.get(uid) }); // the pinned place of one sold as it landed is where it was let go
/** The spot of a minion played a moment ago, or null. */
export function landingSpotOf(uid: string | null | undefined): LandingSpot | null {
  const s = uid ? spots.get(uid) : undefined;
  return s && s.until > performance.now() ? s : null;
}
/** The same, only once that minion is no longer standing there: it was picked up again, or it has left the board. */
export function leftSpotOf(uid: string | null | undefined, card: Element | null): { x: number; y: number } | null {
  if (!card) return soldSpotOf(uid) ?? landingSpotOf(uid);
  return card.classList.contains('dragsrc') ? landingSpotOf(uid) : null;
}
/** A card that is not standing in its slot: in the hand again, or still in the air (its on-play effect can start before it lands). */
const AWAY = '.dragsrc, [data-falling]';
/** How far a card's measured place is from where it comes down (0, 0 for every card but one just played): in the air it is
 *  somewhere else, and picked up again its emptied slot can slide. An effect that reads its box must not start from there. */
export function offSpot(el: Element): { x: number; y: number } {
  if (spots.size === 0) return { x: 0, y: 0 };
  const card = el.closest<HTMLElement>(AWAY) ?? el.querySelector<HTMLElement>(AWAY), at = card ? landingSpotOf(card.dataset.uid) : null;
  if (!card || !at) return { x: 0, y: 0 };
  const r = card.getBoundingClientRect();
  return { x: at.x - (r.left + r.width / 2), y: at.y - (r.top + r.height / 2) };
}
/** `getBoundingClientRect`, for an effect that leaves a card or lands on it: a card in the hand again, or still falling, answers its landing spot. */
export function standingRect(el: Element): DOMRect {
  const r = el.getBoundingClientRect(), d = offSpot(el);
  return d.x === 0 && d.y === 0 ? r : new DOMRect(r.left + d.x, r.top + d.y, r.width, r.height);
}
export function forgetLandingSpots(): void { spots.clear(); sold.clear(); }
