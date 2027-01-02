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
  /** DRAGONSLAYER: "Whenever you cast a Shop spell, this gains +5/+5. Improves every 4 casts." The casts are this copy's own
   *  `spellProgress` (`spellCastImproveSelf`, listed after this one). Gilded x2. */
  spellCastGainImproving(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const steps = Math.floor(Math.max(0, arena.self.spellProgress ?? 0) / Math.max(1, num(params.improveEvery, 4)));
    arena.buff(arena.self, (num(params.attack) + steps * num(params.stepAttack)) * g, (num(params.health) + steps * num(params.stepHealth)) * g);
  },
  /** BATTLE SHARD: "Rally: give your minions +N/+N." The Core is one of them (owner 2026-12-27: all friendly minions, not just adjacent).
   *  `reach` (the Boundless Core): minions summoned later in the fight get it too, like R-AURA-03. */
  rallyBuffAll(arena: EffectArena, params: Record<string, unknown>): void {
    if (params.reach === true) { arena.buffAllOfTribe([...arena.friends()], ['any'], num(params.attack), num(params.health)); return; }
    for (const m of [...arena.friends()]) arena.buff(m, num(params.attack), num(params.health));
  },
  /** GIANT CORE: "Start of Combat: give adjacent minions this minion's stats." Read once, before the first gift. */
  scGiveStatsToAdjacent(arena: EffectArena): void {
    const a = Math.max(0, arena.self.attack);
    const h = Math.max(0, arena.self.maxHealth ?? arena.self.health);
    if (a > 0 || h > 0) for (const m of [...arena.neighboursOf(arena.self)]) arena.buff(m, a, h);
  },
};
