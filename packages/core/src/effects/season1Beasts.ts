import type { ArenaBody, EffectArena } from './arena';

/**
 * ── SEASON 1 BEASTS (owner planner 2026-12-21, set 6, dev only) — the cross-phase bodies ──────────────────────────
 *
 * One body per rule, written against `EffectArena` so the Shop and combat run the SAME rule (the `arena.ts` contract).
 * Their own module, like `cascadesBeasts.ts`, so this batch does not collide with the other Season 1 tribes in
 * `arena.ts`. The wrappers in `factories.ts` (combat) and `recruit.ts` (Shop) own the payload guards.
 */

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const gold = (arena: EffectArena): number => (arena.self.golden ? 2 : 1);

/** "Deal D damage to your minions and give them +A/+H": every friendly minion (or every friendly `tribe` minion) takes
 *  the hit, then +H Health, then +A Attack, through `woundAll` (R-WOUND-01: hits first, their damage-taken reactions,
 *  then the Health), so the step is never lethal (the Health grant is at least the damage). Gilded repeats the whole
 *  step (a second tick), so the damage-taken watchers answer twice, the Hawg / Eatah convention. */
function woundThenBuff(arena: EffectArena, params: Record<string, unknown>): void {
  const tribe = str(params.tribe);
  const dmg = num(params.damage, 1);
  const hp = Math.max(dmg, num(params.health, 1));
  const atk = num(params.attack, 1);
  for (let k = 0; k < gold(arena); k++) {
    arena.tick(() => {
      const targets = arena.friends().filter((f) => !tribe || arena.isTribe(f, tribe));
      arena.woundAll(targets, dmg, hp, atk > 0 ? () => { for (const f of targets) arena.buff(f, atk, 0); } : undefined);
    });
  }
}

export const SEASON1_BEAST_EFFECTS = {
  /** SPINETAIL — "Shout: deal 1 damage to all of your minions, then give them +1/+1." Never lethal (+1 Health heals the
   *  1). In the Shop the Health and Attack are permanent; a combat Shout replay is combat-only. */
  shoutWoundBuffAll(arena: EffectArena, params: Record<string, unknown>): void {
    woundThenBuff(arena, params);
  },

  /** BLOODMOON (Season 1) — "After a friendly Beast attacks, deal 1 damage to your minions and give them +4/+4." A
   *  friendly `attackerTribe` attacker pays. The combat wrapper waits for the swing (`ctx.afterSwing`). */
  afterTribeAttackWoundBuffAll(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    const tribe = str(params.attackerTribe);
    if (!attacker || (tribe && !arena.isTribe(attacker, tribe))) return;
    woundThenBuff(arena, { damage: params.damage, attack: params.attack, health: params.health });
  },

  /** XAVIER — "When a friendly Beast takes damage, give all friendly and summoned Beasts +3/+2." The wrappers gate on
   *  the payload (a friendly `tribe` minion took a landed hit). `buffAllOfTribe` (R-AURA-03): in combat every living
   *  friendly `tribe` minion plus later arrivals this fight; in the Shop a permanent buff on the board's members. */
  onTribeDamagedBuffAllTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const g = gold(arena);
    const a = num(params.attack, 0) * g;
    const h = num(params.health, 0) * g;
    if (a <= 0 && h <= 0) return;
    arena.buffAllOfTribe(arena.friends().filter((f) => arena.isTribe(f, tribe)), [tribe], a, h);
  },

  /** GLOWHORN — "When a friendly Beast attacks, give all friendly and summoned Beasts +6 Attack." A friendly `tribe`
   *  attacker (this body included) pays at once, the same `buffAllOfTribe` grant as Xavier. */
  onTribeAttackBuffAllTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    const tribe = str(params.tribe) || 'beast';
    if (!attacker || !arena.isTribe(attacker, tribe)) return;
    const g = gold(arena);
    const a = num(params.attack, 0) * g;
    const h = num(params.health, 0) * g;
    if (a <= 0 && h <= 0) return;
    arena.buffAllOfTribe(arena.friends().filter((f) => arena.isTribe(f, tribe)), [tribe], a, h);
  },
};

/** GRIM (Season 1): "Improves for every Grim killed this game." The tally rides the run-wide `cardBuffs` map under a
 *  key that is not a card id (`params.killTally`), fed by Grim's own `cardDeathScaler` marker at every death site
 *  (combat's `noteCardDeath`, the Shop's `noteShopCardDeath`), carried home like Spear Warden's. Its value is already
 *  the improvement (+3/+3 per Grim). The ONE read for the effect and both text chains. */
export function grimKillBonus(params: Record<string, unknown> | undefined, cardBuffs: Readonly<Record<string, { attack: number; health: number }>> | undefined): { attack: number; health: number } {
  const key = str(params?.killTally);
  const t = key ? cardBuffs?.[key] : undefined;
  return { attack: Math.max(0, t?.attack ?? 0), health: Math.max(0, t?.health ?? 0) };
}
