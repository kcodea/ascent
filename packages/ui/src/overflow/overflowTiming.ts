/**
 * OVERFLOW, "Into Wraiths" (R-SQUATIMUS-WRAITHS-01, owner 2026-12-20 and 21): when everything happens, in ms at 1x from the
 * moment the bodies with no room leap up. Pure, so the picture, the numbers and the fight's clock can never disagree.
 */
export const SQUATIMUS_ID = 'u3_squatimus';

export const OVERFLOW = {
  /** They leap, are seen for a blink, and start to come apart. The last of the wolf is gone by `gone`. */
  leap: 190, melt: 75, gone: 320,
  /** The first body's magic is all in at `land`, each later one's at most `step` after it. */
  land: 580, step: 90,
  /** The most times one Echo pays out on screen, however many had no room. The rest join the last, so no stat is lost. */
  cap: 2,
  /** Squatimus: he slams at `slam`, and his waves roll along the row this many concept px a ms (a card's frame is 190 wide). */
  slam: 620, wave: 2.7,
  /** A card that picks a minion or two pays at `slam` too, and its ribbon of light lands this long after. */
  send: 185,
  /** From his last slam until nothing of it is left. */
  tail: 1100,
  /** How long the last number gets to be read before the next thing happens, and how little when that is Sylus stirring (he takes his time). */
  read: 200, readAgain: -230,
} as const;

/** One slam: when, whose (which of the row's Squatimuses), how many crests each of its waves has (and so how many ripples a minion feels
 *  from it), how strong the slam is and how strong the auras it lifts are. */
export interface Slam { at: number; giver: number; crests: 1 | 2; power: number; aura: number }
/**
 * The slams one Echo sets off. Never more than two, so no minion ever feels more than two ripples: one Squatimus slams once with a
 * double wave when one body had no room, twice when more had; two of them slam once each. Everything past that lands with the second.
 */
export function slamsFor(bodies: number, givers: number): Slam[] {
  if (bodies <= 0 || givers <= 0) return [];
  const second = OVERFLOW.slam + OVERFLOW.step;
  const folded = bodies > OVERFLOW.cap, first = bodies > 4 ? 0.55 : 1;
  if (givers > 1) return [{ at: OVERFLOW.slam, giver: 0, crests: 1, power: 1, aura: first }, { at: second, giver: 1, crests: 1, power: 1, aura: 1 }];
  if (bodies === 1) return [{ at: OVERFLOW.slam, giver: 0, crests: 2, power: 1, aura: 1 }];
  return [{ at: OVERFLOW.slam, giver: 0, crests: 1, power: 1, aura: first }, { at: second, giver: 0, crests: 1, power: folded ? 1.1 : 0.62, aura: folded ? 1 : 0.55 }];
}
/** Which slam carries what Squatimus `giver` gives for the `body`-th one with no room. */
export const slamOf = (body: number, giver: number, bodies: number, givers: number): number => (givers > 1 ? Math.min(giver, 1) : bodies === 1 ? 0 : Math.min(body, OVERFLOW.cap - 1));
/** When a slam's wave reaches a minion `dx` concept px away. */
export const waveAt = (slam: Pick<Slam, 'at'>, dx: number): number => slam.at + Math.abs(dx) / OVERFLOW.wave;
/** From the leap until his waves have rolled out along a full row, for a clock that cannot see where he stands. */
export const WAVES_OUT_MS = Math.round(OVERFLOW.slam + OVERFLOW.step + (4 * 212) / OVERFLOW.wave);
