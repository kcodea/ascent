import type { EffectArena } from './arena';

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);

/**
 * THE TWO HERO MINIONS (owner 2026-12-26): Fable's legends (The Storyteller) and the Core's Shards (Nexus). One body per
 * effect for both phases; the phase wrappers live beside every other factory (`factories.ts`, `recruit.ts`).
 */
export const HERO_MINION_EFFECTS = {
  /** DRAGONSLAYER: "Rally: give your minions +4/+4 permanently. Improves every 10 friendly attacks." The improvement is
   *  this copy's `summonBonus`; the attack resolver counts the attacks (`friendlyAttacksImprove`). Gilded x2. */
  rallyGiveAllPermanent(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const bonus = arena.self.summonBonus ?? 0;
    for (const m of arena.friends()) arena.buffPermanent(m, (num(params.attack, 4) + bonus) * g, (num(params.health, 4) + bonus) * g);
  },
  /** BATTLE SHARD: "Rally: give adjacent minions the Pulse in Attack and Health." */
  rallyBuffAdjacent(arena: EffectArena, params: Record<string, unknown>): void {
    for (const m of arena.neighboursOf(arena.self)) arena.buff(m, num(params.attack), num(params.health));
  },
  /** GIANT SHARD: "Start of Combat: give adjacent minions the Core's stats." Read once, before the first gift. */
  scGiveStatsToAdjacent(arena: EffectArena): void {
    const a = Math.max(0, arena.self.attack);
    const h = Math.max(0, arena.self.maxHealth ?? arena.self.health);
    if (a > 0 || h > 0) for (const m of [...arena.neighboursOf(arena.self)]) arena.buff(m, a, h);
  },
};
