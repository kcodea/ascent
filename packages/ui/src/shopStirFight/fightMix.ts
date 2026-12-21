/**
 * SHOP BUFFS IN A FIGHT, the sound (R-SHOP-STIR-02). In a folder of its own because its clips belong to the minions that can give one
 * in a fight: a phone decodes them ahead only while one of those is about (`CARD_FX_CLIPS`), not in every game.
 * `shop-mist-gather` is the half second of `stars-implode` that is heard here (from 0.5224 s on), so a phone holds less.
 */
import { match, PEAK, type StirCue } from '../shopStir/stirMix';
import { POP } from '../shopStir/stirTiming';

/** In a fight: a breath as the mist leaves, a rise under it, the same soft landing. */
export const fightStirMix = (one: boolean): readonly StirCue[] => {
  const g = (one ? 1.96 : 1.87) * 0.62;
  return [
    [0, 'fx/shop-mist-gather', 0.14 * match(0.22) * g, 1.4, 0.1176, 0.35 * 1.4],
    [POP.hit - 250, 'fx/rise-wisp', 0.16 * match(0.15) * g, 1, 0.04, 0.5],
    [POP.hit - PEAK / 0.85, 'fx/evolve-land', (one ? 0.34 : 0.42) * match(0.59) * g, 0.85, 0, 0],
  ];
};
