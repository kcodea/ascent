/** Jensen & Fi's Parting Gift (R-JENSEN-GIFT-01): what the beat clock needs to know, with nothing drawn behind it. All ms at 1x. */
import type { CombatEvent } from '@game/core';

/** The one card this belongs to. */
export const JENSEN_ID = 'jenkins';
/**
 * Time 0 is the moment the game's own purple Echo skull bursts. `thrown`: the dynamite leaves the empty place. `bounce`: it hits the
 * table just short. `near` to `land`: the killer gives under it as it drops on. `blow`: it goes off, and the killer leaves the board.
 * `end`: the last light is gone. `read`: the least a blast is on screen before the next thing happens.
 */
export const GIFT = { thrown: 30, bounce: 330, near: 400, land: 440, blow: 682, end: 1450, read: 420 } as const;
/** A killer that came back is hit again: the next one is thrown this long after it has returned. */
export const GIFT_AGAIN_MS = 220;

/** What the engine stamps on the hit that destroys the killer. */
export const GIFT_KEY = 'factory:deathrattleDestroyKiller:onDeath';
export type GiftHit = Extract<CombatEvent, { type: 'dmg' }> & { key: typeof GIFT_KEY };
export const isGiftHit = (e: CombatEvent | undefined): e is GiftHit => e?.type === 'dmg' && (e as { key?: string }).key === GIFT_KEY;
