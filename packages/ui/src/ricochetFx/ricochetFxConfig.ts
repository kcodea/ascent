/**
 * RICOCHET FX timing and look (keyword `RC`, owner 2026-11-30). ONE table times the beat clock (`ricochetLeadMs` in
 * `choreo/channels/ricochetHits.ts`), the Pixi scene (`ricochetFxScene.ts`) and the landing sounds, so the numbers,
 * the picture and the sound cannot drift apart. All times are 1x ms from the main hit's CONTACT (the impact beat).
 *
 *   0          the hit lands on the target: a kick of light and chips off its face
 *   launchMs   the first fragment glances off the target and caroms away on a high arc
 *   + staggerMs the second fragment leaves the other way
 *   + travelMs each fragment lands on its minion: a small flash, a ring on the board, chips thrown out; its number
 *              pops on that landing (the splash beat is held for exactly this, then `readMs`)
 *   + landTailMs everything the landing left has faded
 */
export const RICOCHET_FX = {
  /** Contact to the first fragment leaving the target (the kick reads first). */
  launchMs: 40,
  /** Each fragment's flight. */
  travelMs: 205,
  /** The second fragment leaves this much after the first (and lands that much later). */
  staggerMs: 30,
  /** A breath after the last landing before the splash beat commits its numbers. */
  readMs: 10,
  /** The landing's flash, ring and chips are gone this long after it. */
  landTailMs: 300,
  /** The kick at the target: its flash's length. */
  kickMs: 130,
  /** The arc's height, as a share of the flight's length (capped by `arcMaxPx`, floored by `arcMinPx`). */
  arcShare: 0.42,
  arcMinPx: 46,
  arcMaxPx: 170,
  /** Chips thrown out at each landing, sparks at each landing, chips kicked off the target at contact. */
  landChips: 5,
  landSparks: 6,
  kickChips: 4,
  /** Sound: one smack per landing (the existing strike family, `sfx.hit`), at this volume share. */
  landSound: true,
} as const;

/** Most fragments one Ricochet throws (the engine's `RICOCHET_TARGETS`, mirrored here so a scene is sized once). */
export const RICOCHET_MAX_TARGETS = 2;

/** 1x ms after contact at which fragment `k` leaves the target and lands. */
export function ricochetDepartAt(k: number): number {
  return RICOCHET_FX.launchMs + k * RICOCHET_FX.staggerMs;
}
export function ricochetLandAt(k: number): number {
  return ricochetDepartAt(k) + RICOCHET_FX.travelMs;
}
/** The scene's whole length for `n` fragments (1x ms). */
export function ricochetLengthMs(n: number): number {
  return n <= 0 ? RICOCHET_FX.kickMs : ricochetLandAt(n - 1) + RICOCHET_FX.landTailMs;
}
