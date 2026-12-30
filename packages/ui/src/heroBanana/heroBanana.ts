/**
 * THE BANANA CANNON RUNNER: Oona's painted cannon fires a burst, the last banana sticks in the face, and the hero hammers it in until it bursts (`bananaCannon.ts` is the attack; everything shared is `../heroAttack/paint/`).
 * Owner pick 2026-12-30, in place of the attack this name had before.
 */
import { paintConfigStore } from '../heroAttack/paint/paintConfig';
import { playPaintedAttack, type PaintedAttackDef, type PaintedAttackHandle, type PaintedAttackOptions } from '../heroAttack/paint/paintedAttack';
import { BANANA_AFTER, BANANA_TIERS, bananaSounds, drawBanana } from './bananaCannon';

export const bananaStore = paintConfigStore('banana');

export const BANANA: PaintedAttackDef<(typeof BANANA_TIERS)[number]> = {
  style: 'banana', tiers: BANANA_TIERS, after: BANANA_AFTER, pictures: ['banana', 'stake', 'cannon', 'cannonFired'], sounds: bananaSounds, draw: drawBanana,
};

/** Plays Banana Cannon. The blow lands via `onImpact`, once. */
export const playHeroBanana = (o: PaintedAttackOptions): PaintedAttackHandle => playPaintedAttack(BANANA, bananaStore, o);
