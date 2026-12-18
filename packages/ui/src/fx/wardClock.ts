/** MIRROR SHEEN's timing (R-MIRROR-TENDRIL-FX-01), ms from the Ward's break. Shared by the beat clock, which holds the
 *  damage for it, and by the drawing, so the two can never drift. */

/** When the tendril bursts out of a rune that had to charge (the owner's pick of three lengths). */
export const WARD_BURST_MS = 540;
/** From the burst: the tendril catches the glass, then hits. The number, the shove and the Health land on the hit. */
export const TENDRIL_CATCH_MS = 95;
export const TENDRIL_HIT_MS = 230;
/** …and the last bit of glass is gone this long after the hit. */
const AFTER_HIT_MS = 460;
/**
 * THE HOT RUNE: for this long after a burst the rune is still hot, so the next Ward skips the charge and its tendril
 * bursts `HOT_BURST_MS` after the break. Without it a Cleave through three Wards would wait out three full charges.
 * 0 TURNS IT OFF: every Ward then charges in full.
 */
export const HOT_RUNE_MS = 1000;
export const HOT_BURST_MS = 90;
/** When a shot that bursts at `burst` hits, and when it is over. */
export const wardHitMs = (burst: number): number => burst + TENDRIL_HIT_MS;
export const wardEndMs = (burst: number): number => wardHitMs(burst) + AFTER_HIT_MS;
