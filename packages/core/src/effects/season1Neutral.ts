import { oneOfEachType, randomClaimOrder, type EffectArena } from './arena';

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);

/** SYMPHONY (Season 1): "Improves for every Symphony played this game." The run-wide improvement so far, kept in
 *  `cardBuffs` under `params.playedTally` (a key that is no card id, Grim's shape), so it rides into combat and onto a
 *  snapshot. The ONE read for the effect (both phases) and both text chains. */
export function playedTallyBonus(params: Record<string, unknown> | undefined, cardBuffs: Readonly<Record<string, { attack: number; health: number }>> | undefined): { attack: number; health: number } {
  const key = typeof params?.playedTally === 'string' ? params.playedTally : '';
  const t = key ? cardBuffs?.[key] : undefined;
  return { attack: Math.max(0, t?.attack ?? 0), health: Math.max(0, t?.health ?? 0) };
}

export const SEASON1_NEUTRAL_EFFECTS = {
  /** N-GIN 1: "Start of Combat: gain the stats of adjacent minions." Their current Attack and Health, read together before
   *  the gain. Combat-only in a fight; a Shop trigger of the Start of Combat is permanent. Gilded doubles the total. */
  scGainAdjacentStats(arena: EffectArena): void {
    const g = arena.self.golden ? 2 : 1;
    const sides = arena.neighboursOf(arena.self);
    const a = sides.reduce((t, m) => t + Math.max(0, m.attack), 0) * g;
    const h = sides.reduce((t, m) => t + Math.max(0, m.health), 0) * g;
    if (a > 0 || h > 0) arena.buff(arena.self, a, h);
  },

  /** SYMPHONY: "Shout: give 3 minions of different tribes +2/+2. Improves for every Symphony played this game." One random
   *  friendly minion of each type (`oneOfEachType`, R-ONE-PER-TRIBE-RANDOM-01), at most `count` of them, picked at random
   *  and paid in board order. A body with no type is never picked. `bonusAttack` / `bonusHealth` = the improvement the phase
   *  wrapper read (`playedTallyBonus`). Gilded doubles the total. */
  shoutBuffDifferentTypes(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (num(params.attack, 2) + num(params.bonusAttack)) * g;
    const h = (num(params.health, 2) + num(params.bonusHealth)) * g;
    const each = oneOfEachType(arena, arena.friends());
    const count = Math.max(1, num(params.count, 3));
    const chosen = each.length <= count ? each : new Set(randomClaimOrder(arena.rng(), each).slice(0, count));
    for (const f of each) if (chosen === each || (chosen as Set<unknown>).has(f)) arena.buff(f, a, h);
  },
};
