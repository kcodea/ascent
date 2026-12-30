/**
 * THE GRAVE CALL RUNNER: teal tendrils drag the enemy's soul out across the table and let it snap back into them (`soulRip.ts` is the attack; everything shared is `../heroAttack/paint/`).
 * Owner pick 2026-12-30, in place of the attack this name had before.
 */
import { paintConfigStore } from '../heroAttack/paint/paintConfig';
import { playPaintedAttack, type PaintedAttackDef, type PaintedAttackHandle, type PaintedAttackOptions } from '../heroAttack/paint/paintedAttack';
import { drawSoulRip, SOUL_AFTER, SOUL_TIERS, soulSounds } from './soulRip';

export const undeadStore = paintConfigStore('undead');

export const UNDEAD: PaintedAttackDef<(typeof SOUL_TIERS)[number]> = {
  style: 'undead', tiers: SOUL_TIERS, after: SOUL_AFTER, pictures: [], sounds: soulSounds, draw: drawSoulRip,
};

/** Plays Grave Call. The blow lands via `onImpact`, once. */
export const playHeroUndead = (o: PaintedAttackOptions): PaintedAttackHandle => playPaintedAttack(UNDEAD, undeadStore, o);
