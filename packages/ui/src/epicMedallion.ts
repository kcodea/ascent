import { season1ForkBase } from '@game/content';

/**
 * "Epic" units — those that change the NUMBER OF TIMES something happens (trigger / cast multipliers: Drakko's
 * Shouts twice, Sylus's Echoes an extra time, Chronos's End-of-Turn twice, Yazzus's targeted spells again, …).
 * They wear a SEPARATE 'epic' medallion, distinct from the mechanic gem: always the same icon (no gild / silver
 * treatment), positioned + sized by its own tuner (epicMedallionConfig.ts), sharing the medallion drop shadow.
 *
 * Curated BY CARD ID for owner control (many carry a `triggerMultiplier` in content, but Yazzus is resolved by
 * id in @game/sim, so a data predicate would miss it — an explicit set is the reliable, owner-editable source).
 */
export const EPIC_UNITS: ReadonlySet<string> = new Set([
  // The four named units.
  'drummer', // Drakko — Shouts trigger twice
  'sylus',   // Echoes trigger 1 additional time
  'chronos', // End of Turn effects trigger twice
  'yazzus',  // targeted spells cast an additional time
  // Group A — trigger multipliers, same archetype (owner ask 2026-09-23).
  'uron',                    // Uron, Oathbringer — Rallies / End of Turns / Start of Combats +1
  'zyff',                    // Zyff, the Betrayer — Battlecries + Deathrattles +1
  'echowarden',              // Echo Warden — summons trigger one more time
  'attachmentconductor',     // Attachment Conductor — Magnetics magnetize twice
  'b2_elderhorn',            // Elderhorn — Beast Rallies + Echoes +1 (board aura since 2026-10-07)
  'd2_orivax',               // Orivax — Shouts +2 (board aura since 2026-10-07)
  'dw_edward',               // Edward Keg-hands — hand-cast Dwarven Ales have double effect
  'ce3_constellationprime',  // Constellation Prime — Star Crashes cast an additional time
  'k_deepdelve',             // Deepdelve Paragon — Rubies in combat give 2× stats (owner ask 2026-09-23)
  // Owner picks 2026-12-31 (the medallion review).
  's6_suulomades',           // Suulomades — targeted spells on Dragons cast an additional time
  'd3_morro',                // Queen Morro — Shop spells cast an additional time in combat
  's6_n2_grandarchitect',    // Grand Architect — Equipment gains an additional charge
  's6_k_danny',              // Danny — Rubies cast on this cast an additional time
]);

export function isEpicUnit(cardId: string): boolean {
  return EPIC_UNITS.has(cardId) || EPIC_UNITS.has(season1ForkBase(cardId)); // a Season 1 fork (Uron) wears its base's medallion
}

/** Per-card epic art override — a specific epic unit wears its own icon instead of the default. Keyed cardId → art id.
 *  EMPTY since 2026-10-07: Elderhorn / Orivax wore the bespoke "epic choose one" icon (owner ask 2026-09-23) while they
 *  were Choose Ones; as board auras they wear the same default epic gem as Drakko / Sylus (owner ruling 2026-10-07:
 *  "fix their icons to now be the special gem icon that drakko/sylus use etc"). The mechanism stays for future use. */
const EPIC_ART_OVERRIDE: Readonly<Record<string, string>> = {};

/** The default epic medallion art (used by the tuner preview). BASE_URL-relative (itch/exe serve from a CDN sub-path). */
export const EPIC_MEDALLION_SRC = `${import.meta.env.BASE_URL}medallions/epic.webp`;

/** The epic art URL for a specific card — its override if any, else the default. All the badge chrome (size,
 *  placement, glow, drop shadow) is art-agnostic, so an override just swaps the picture. */
export function epicMedallionSrc(cardId: string): string {
  const art = EPIC_ART_OVERRIDE[cardId];
  return art ? `${import.meta.env.BASE_URL}medallions/${art}.webp` : EPIC_MEDALLION_SRC;
}
