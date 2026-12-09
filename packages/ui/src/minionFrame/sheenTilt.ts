/**
 * The GLASS SHEEN's answer to a dragged card's tilt (thin-ring trial, 2026-12-09).
 *
 * The sheen (`.csheen`, the highlights of the glass dome over a minion's portrait) is its own image, so the drag loop
 * can slide it over the art as the card dives. It LAGS the motion: a card moving east tips its right edge away, and
 * the highlight slips west, the way the reflection of a light fixed in the room would. A small turn rides along so it
 * does not read as a rigid slide. Transform only, so the compositor moves it and nothing repaints.
 */

/** How far the sheen slides at full tilt, as a percent of its own box (about 7px on a board card). */
export const SHEEN_SHIFT_PCT = 3.2;
/** How far it turns at full sideways tilt, degrees. Small: the opening is an oval, so a big turn would push a
 *  crescent out under the ring. */
export const SHEEN_SPIN_DEG = 5;

/**
 * The transform for the sheen at a tilt of `tiltX` / `tiltY`: the card's rotateX / rotateY as a share of the drag's
 * tilt ceiling (-1..1; values outside are clamped). 0, 0 is the resting sheen.
 */
export function sheenTransform(tiltX: number, tiltY: number): string {
  const x = Math.max(-1, Math.min(1, tiltX)), y = Math.max(-1, Math.min(1, tiltY));
  const tx = -y * SHEEN_SHIFT_PCT, ty = x * SHEEN_SHIFT_PCT, spin = -y * SHEEN_SPIN_DEG;
  return `translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) rotate(${spin.toFixed(2)}deg)`;
}
