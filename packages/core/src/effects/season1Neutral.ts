import { improveOrchestral, orchestralBonus, oneOfEachType, randomClaimOrder, type EffectArena } from './arena';

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);

/** ORCHESTRAL (R-S6-ORCHESTRAL-01): what an Orchestral minion gives right now: its printed amount plus its OWN improve
 *  amount for every time the side improved them, doubled when Gilded (`orchestralBonus`, arena.ts). */
const orchestralGrant = (arena: EffectArena, params: Record<string, unknown>): { a: number; h: number } => {
  const g = arena.self.golden ? 2 : 1, n = orchestralBonus(arena, params);
  return { a: (num(params.attack) + n) * g, h: (num(params.health) + n) * g };
};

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

  /** SYMPHONY: "Shout: give 3 minions of different types +2/+2. Improve your Orchestral minions." One random friendly minion
   *  of each type (`oneOfEachType`, R-ONE-PER-TRIBE-RANDOM-01), at most `count` of them, picked at random and paid in board
   *  order. A body with no type is never picked. */
  shoutBuffDifferentTypes(arena: EffectArena, params: Record<string, unknown>): void {
    const { a, h } = orchestralGrant(arena, params);
    const each = oneOfEachType(arena, arena.friends());
    const count = Math.max(1, num(params.count, 3));
    const chosen = each.length <= count ? each : new Set(randomClaimOrder(arena.rng(), each).slice(0, count));
    for (const f of each) if (chosen === each || (chosen as Set<unknown>).has(f)) arena.buff(f, a, h);
    improveOrchestral(arena, params);
  },

  /** PHIL: "Sell: give your minions +1/+1 and improve your Orchestral minions." The sold body has already left the board. */
  sellBuffAllImprove(arena: EffectArena, params: Record<string, unknown>): void {
    const { a, h } = orchestralGrant(arena, params);
    for (const f of arena.friends()) if (f !== arena.self) arena.buff(f, a, h);
    improveOrchestral(arena, params);
  },
};
