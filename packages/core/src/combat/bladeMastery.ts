/**
 * GORUN (Blade Mastery): the one place its numbers live. Both the simulator's mid-fight grant and the Shop's live text
 * read these, so the two can never drift. Owner balance 2026-11-30: "+1 attack, improves by +1 every 5 attacks"
 * (was +3, +3 more every 8).
 */
export const BLADE_GRANT_BASE = 1;
export const BLADE_GRANT_STEP = 1;
export const BLADE_ATTACKS_PER_STEP = 5;
/** The grant after `attacks` friendly attacks (run lifetime plus this fight). */
export function bladeGrantForAttacks(attacks: number): number {
  return BLADE_GRANT_BASE + BLADE_GRANT_STEP * Math.floor(Math.max(0, attacks) / BLADE_ATTACKS_PER_STEP);
}
