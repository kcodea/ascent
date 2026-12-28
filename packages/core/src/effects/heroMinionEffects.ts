import type { EffectArena } from './arena';

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);

/**
 * THE TWO HERO MINIONS (owner 2026-12-26): Fable's legends (The Storyteller) and the Core's Shards (Nexus). One body per
 * effect for both phases; the phase wrappers live beside every other factory (`factories.ts`, `recruit.ts`).
 */
/** The Gem Baron's own Ruby is on its way: it is a spell too, and must never wake him (or a copy of him) again. */
let GEMMING = false;

export const HERO_MINION_EFFECTS = {
  /** GEM BARON: "Whenever you cast a spell, cast a Ruby on this." Gilded: two. */
  spellCastRubySelf(arena: EffectArena): void {
    if (GEMMING) return;
    GEMMING = true;
    try { arena.playRubiesOn(arena.self, arena.self.golden ? 2 : 1); } finally { GEMMING = false; }
  },
  /** DRAGONSLAYER: "Rally: give your minions +4/+4 permanently. Improves every 10 friendly attacks." The improvement is
   *  this copy's `summonBonus`; the attack resolver counts the attacks (`friendlyAttacksImprove`). Gilded x2. */
  rallyGiveAllPermanent(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const bonus = arena.self.summonBonus ?? 0;
    for (const m of arena.friends()) arena.buffPermanent(m, (num(params.attack, 4) + bonus) * g, (num(params.health, 4) + bonus) * g);
  },
  /** BATTLE SHARD: "Rally: give your minions +N/+N." The Core is one of them (owner 2026-12-27: all friendly minions, not just adjacent). */
  rallyBuffAll(arena: EffectArena, params: Record<string, unknown>): void {
    for (const m of [...arena.friends()]) arena.buff(m, num(params.attack), num(params.health));
  },
  /** GIANT CORE: "Start of Combat: give adjacent minions this minion's stats." Read once, before the first gift. */
  scGiveStatsToAdjacent(arena: EffectArena): void {
    const a = Math.max(0, arena.self.attack);
    const h = Math.max(0, arena.self.maxHealth ?? arena.self.health);
    if (a > 0 || h > 0) for (const m of [...arena.neighboursOf(arena.self)]) arena.buff(m, a, h);
  },
  /** CROSSED CORE: "Start of Combat: the left minion gains the right one's Attack, and the right minion gains the left
   *  one's Health." Both are read before either gift. With a minion on one side only, nothing. */
  scCrossAdjacent(arena: EffectArena): void {
    const [left, right] = arena.neighboursOf(arena.self);
    if (!left || !right) return;
    const a = Math.max(0, right.attack), h = Math.max(0, left.maxHealth ?? left.health);
    if (a > 0) arena.buff(left, a, 0);
    if (h > 0) arena.buff(right, 0, h);
  },
};
