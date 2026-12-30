/**
 * THE VENOM VOLLEY RUNNER: one dart, veins that spread and beat like a heart, and a burst of venom (`badBlood.ts` is the attack; everything shared is `../heroAttack/paint/`).
 * Owner pick 2026-12-30, in place of the attack this name had before.
 */
import { paintConfigStore } from '../heroAttack/paint/paintConfig';
import { playPaintedAttack, type PaintedAttackDef, type PaintedAttackHandle, type PaintedAttackOptions } from '../heroAttack/paint/paintedAttack';
import { BLOOD_AFTER, BLOOD_TIERS, bloodSounds, drawBadBlood } from './badBlood';

export const poisonStore = paintConfigStore('poison');

export const POISON: PaintedAttackDef<(typeof BLOOD_TIERS)[number]> = {
  style: 'poison', tiers: BLOOD_TIERS, after: BLOOD_AFTER, pictures: [], sounds: bloodSounds, draw: drawBadBlood,
};

/** Plays Venom Volley. The blow lands via `onImpact`, once. */
export const playHeroPoison = (o: PaintedAttackOptions): PaintedAttackHandle => playPaintedAttack(POISON, poisonStore, o);
