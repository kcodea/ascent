/**
 * THE TOP ROPE RUNNER: the hero whips the enemy into a glowing rope and meets them with a clothesline (`slingshot.ts` is the attack; everything shared is `../heroAttack/paint/`).
 * Owner pick 2026-12-30, in place of the attack this name had before.
 */
import { paintConfigStore } from '../heroAttack/paint/paintConfig';
import { playPaintedAttack, type PaintedAttackDef, type PaintedAttackHandle, type PaintedAttackOptions } from '../heroAttack/paint/paintedAttack';
import { drawSlingshot, SLING_AFTER, SLING_TIERS, slingBlow, slingSounds } from './slingshot';

export const wrestleStore = paintConfigStore('wrestle');

export const WRESTLE: PaintedAttackDef<(typeof SLING_TIERS)[number]> = {
  style: 'wrestle', tiers: SLING_TIERS, after: SLING_AFTER, pictures: [], sounds: slingSounds, draw: drawSlingshot, blowAt: slingBlow, throws: true,
};

/** Plays Top Rope. The blow lands via `onImpact`, once. */
export const playHeroWrestle = (o: PaintedAttackOptions): PaintedAttackHandle => playPaintedAttack(WRESTLE, wrestleStore, o);
