/**
 * FLASHOVER'S FUSE (R-FX-FLASHOVER-FUSE-01), its sound, one burst: [ms after the Health goes up, clip, level]. The owner-approved
 * concept's mix (2026-12-19): fireworks ignite as Flashover flicks the spark, a short fuse hiss while it burns, and crit shing
 * with the Attack pill sound as the number ignites. Game clips, played whole. Named here, in the card's own folder, so a phone
 * decodes them ahead only while Flashover can act (`CARD_FX_CLIPS`, audio/codeClips.ts), not in every game.
 */
export const FLASHOVER_FUSE_MIX: ReadonlyArray<readonly [number, string, number]> = [
  [60, 'fx/fireworks-ignite', 0.4],
  [230, 'fx/fireworks-fuse', 0.32],
  [450, 'fx/crit-shing', 0.22],
  [450, 'AttackPillAdd', 0.45],
];
