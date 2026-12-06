/**
 * PACK OPENING: THE HOLOGRAPHIC PULL (owner 2026-12-05: "a dedicated animation with unique sound effects that really
 * emphasize the moment. this is one of the more rare moments in the game"). A holographic version is a 1% drop that
 * REPLACES a duplicate, and the reveal says so (owner 2026-12-06: "i want it to start by it showing duplicate per normal
 * but then the card immediately starts shaking as energy pulls in, then it pulses and reveals the holographic card"):
 *
 *   DUP     the card flips like any duplicate: the plain skin, the Duplicate stamp, its Aether.
 *   CHARGE  the moment it lands it starts to shake; rings of light are pulled IN to it under the charge sound, and the
 *           theatre darkens at its edges (`HOLO_CHARGE_MS`).
 *   BLAST   the pulse: rings blast OUT (the ripple), a bloom, a shake, the holographic medallion, the callout; the
 *           stamp is gone and the card now wears its foil, which follows the pointer. The next flip waits
 *           `HOLO_HOLD_MS`, then the rim and the callout fade (OUT).
 *
 * A FIRST PASS: the three sounds are placeholders built from clips already in the game (packSounds.ts CARD_CUES
 * holoCharge / holoBlast / holoReveal), there to be replaced. Everything that moves is a `transform` / `opacity`
 * animation over static paint (packOpening.css). Reduced motion: the card shows holographic at once, with the reveal
 * sound and the hold.
 */

/** How long the landed "duplicate" shakes and pulls energy in before the pulse (ms, at speed 1). */
export const HOLO_CHARGE_MS = 1100;
/** How long the revealed card is held after the pulse before the next flip may start, and before the rim fades (ms). */
export const HOLO_HOLD_MS = 1600;

/** Where the moment is once the card has landed. */
export type HoloStage = 'charge' | 'blast' | 'out';
/** What a holographic card's FACE shows before the pulse: the duplicate it replaces, at rest (`dup`) or charging. */
export type HoloFaceStage = 'dup' | 'charge';
