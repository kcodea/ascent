/**
 * PACK OPENING: THE HOLOGRAPHIC PULL (owner 2026-12-05: "a dedicated animation with unique sound effects that really
 * emphasize the moment. this is one of the more rare moments in the game"). A holographic version is a 1% drop, so its
 * reveal interrupts the ordinary flip instead of decorating it:
 *
 *   TELL  the card starts to turn: the theatre darkens at its edges under a prismatic rim, and the tell sound rises.
 *   TURN  the turn is slower and heavier than an Ancient's (`HOLO_FLIP_HALF_MS` each half), under the turn sound.
 *   LAND  the face comes to rest: a prismatic burst behind it, a shake, the HOLOGRAPHIC callout, one glint across the
 *         foil, and the landing sound. The next flip waits `HOLO_HOLD_MS`, then the rim and the callout fade.
 *
 * A FIRST PASS: the three sounds are placeholders built from clips already in the game (packSounds.ts CARD_CUES
 * holoTell / holoTurn / holoLand), there to be replaced. Everything that moves is a one-shot `transform` / `opacity`
 * animation over static paint (packOpening.css). Reduced motion: the landing sound and the hold only.
 */

/** Each half of a holographic card's flip (ms). An Ancient's is 560 (cardFlip.ts FLIP_HALF_BY_RARITY). */
export const HOLO_FLIP_HALF_MS = 760;
/** How long the landed card is held before the next flip may start, and before the rim fades (ms, at speed 1). */
export const HOLO_HOLD_MS = 1500;

/** Where the moment is: the tell (from the flip's start), the landing, then fading out. */
export type HoloStage = 'tell' | 'land' | 'out';
