/**
 * WHERE THE REFERENCED-CARD POPUP SITS.
 *
 * Extracted from `Card.tsx` so it can be reasoned about and tested at all — inside the component it lives in
 * a `setTimeout` and is otherwise observable only by hovering a particular card at a particular window width.
 * (It lives in its own module rather than being exported from `Card.tsx` because a non-component export there
 * costs React Fast Refresh for the whole file.)
 *
 * Three cases, and the third is the one the owner reported (2026-08-31: *"please dont shove it off to the
 * left side of the screen"*): a cluster too wide for EITHER side used to clamp to the left edge, which laps
 * the hovered card and the left-hand UI both, and reads as the popup having escaped rather than been placed.
 */
export function refPopupLeft(args: {
  /** The hovered card's viewport rect edges. */
  cardLeft: number;
  cardRight: number;
  /** The whole cluster's estimated width — every preview card, the gaps, and the keyword-defs column. */
  tipW: number;
  viewportW: number;
  gap?: number;
  /** How close to the viewport edge the popup may sit. */
  edge?: number;
  /** Try the left first: what was hovered is on the left of its group (the first of two Choose One options). */
  leftFirst?: boolean;
}): number {
  const { cardLeft, cardRight, tipW, viewportW, gap = 10, edge = 6, leftFirst } = args;
  const fitsLeft = cardLeft - gap - tipW >= edge;
  if (leftFirst && fitsLeft) return cardLeft - gap - tipW;
  const flip = cardRight + gap + tipW > viewportW - edge; // off the right edge → try the left
  if (!flip) return cardRight + gap;
  if (fitsLeft) return cardLeft - gap - tipW;
  // Fits on neither side: centre it. `Math.max` keeps a cluster wider than the viewport on-screen at all,
  // which is the one case where the edge really is the best answer available.
  return Math.max(edge, Math.round((viewportW - tipW) / 2));
}

/** How much smaller a chain too wide for either side is drawn, so it stops short of what was hovered instead of lying over it
 *  (R-REFS-EVERYWHERE-01: more cards carry two or three now). Never under 0.7: past that the words are too small, and centred wins. */
export function refPopupFitScale(args: { anchorLeft: number; anchorRight: number; w: number; viewportW: number; gap?: number; edge?: number }): number {
  const { anchorLeft, anchorRight, w, viewportW, gap = 10, edge = 6 } = args;
  const room = Math.max(anchorLeft, viewportW - anchorRight) - gap - edge - 1;
  return w <= room || room / w < 0.7 ? 1 : room / w;
}

/** Where an OPEN popup settles once its real size is known (`useFitRefPopup`). */
export interface RefPopupFit { left: number; top: number; origin: 'left' | 'right' }

/**
 * THE SECOND, MEASURED PASS (player report 2026-10-08: *"I can't read the Lasso spell when the Rune of Lassoing is
 * the rightmost rune"*). Every surface places its popup on open from an ESTIMATED width, and an estimate that runs
 * short never flips: the Rune of Lassoing's two plated cards (Rope Wrangler, then Lasso) measured ~480 px against
 * a ~300 px estimate, so the chain opened right and the Lasso ran off the screen. Given the popup's MEASURED
 * width and height this re-runs the same rule as `refPopupLeft` (right if it fits, else left, else centred) and
 * clamps the top, so the whole chain lands on screen whatever the estimate said.
 */
export function fitRefPopup(args: {
  /** The hovered element's rect edges (stage px). */
  anchorLeft: number;
  anchorRight: number;
  /** The top the surface wants before clamping (usually the hovered element's top). */
  prefTop: number;
  /** The popup's measured footprint (stage px). */
  w: number;
  h: number;
  viewportW: number;
  viewportH: number;
  gap?: number;
  edge?: number;
  leftFirst?: boolean;
}): RefPopupFit {
  const { anchorLeft, anchorRight, prefTop, w, h, viewportW, viewportH, gap = 10, edge = 6, leftFirst } = args;
  const left = refPopupLeft({ cardLeft: anchorLeft, cardRight: anchorRight, tipW: w, viewportW, gap, edge, leftFirst });
  const top = Math.max(edge, Math.min(prefTop, viewportH - h - edge));
  return { left, top, origin: left < anchorLeft ? 'right' : 'left' };
}

/**
 * WHAT A PREVIEW MUST STAY CLEAR OF (owner 2027-01-01 on a Choose One: "the splintered Ruby looks like it's encroaching on the
 * two options ... appropriately off to the side"). A plated card's stone body is wider than its box, so the body counts; and an
 * offer is read as one thing, so its preview stands clear of EVERY option, on the hovered one's own side. `boxes`: the whole
 * offer, the hovered card's included (just that one where there is no offer).
 */
export function refAnchor(own: { left: number; right: number }, boxes: readonly { left: number; right: number }[]): { left: number; right: number; leftFirst: boolean } {
  const left = Math.min(own.left, ...boxes.map((b) => b.left)), right = Math.max(own.right, ...boxes.map((b) => b.right));
  return { left, right, leftFirst: boxes.length > 1 && own.left + own.right < left + right - 1 };
}
