import type { ArenaBody, EffectArena } from './arena';

/**
 * ── CASCADES BEASTS (owner 2026-11-29) — the cross-phase bodies ────────────────────────────────────────────────
 *
 * One body per card, written against `EffectArena` so the Shop and combat run the SAME rule (the `arena.ts`
 * contract). They live in their own module only so this batch does not collide with the other Outskirts batches in
 * `arena.ts`; the wrappers in `factories.ts` (combat) and `recruit.ts` (Shop) own the payload guards, exactly as for
 * every `ARENA_EFFECTS` body.
 */

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const gold = (arena: EffectArena): number => (arena.self.golden ? 2 : 1);

/** The map key of a run tally (`RunState.tribeUnionPlays`): the union sorted and `+`-joined, the same key
 *  `tribeUnionKey` (sim `runTally.ts`) writes. */
export function tallyKey(tribes: readonly string[]): string {
  return [...tribes].map(String).sort().join('+');
}

/** The run-tally key list a card names (`tribes: ['beast']`). */
export function tallyTribes(params: Record<string, unknown> | undefined): string[] {
  const t = params?.tribes;
  return Array.isArray(t) ? t.map(String) : [];
}

/** WAR COLT: what one Rally gives, for `played` Beasts played (this turn since 2026-12-11; this game before). The ONE
 *  formula the effect and both live-text chains read. */
export function warColtGrant(params: Record<string, unknown> | undefined, golden: boolean, played: number): { attack: number; health: number } {
  const g = golden ? 2 : 1;
  const n = Math.max(0, played);
  return { attack: num(params?.attack, 1) * g * n, health: num(params?.health, 2) * g * n };
}

export const CASCADES_BEAST_EFFECTS = {
  /** CLUCK — "When you summon a Beast, gain +1/+1 permanently." ANOTHER friendly `tribe` minion arriving (played or
   *  summoned in the Shop, summoned in combat, a hand-summon included) grows this body for good in both phases: a Shop
   *  buff is permanent by nature, a combat gain is booked on the carry-back (`buffPermanent`). Golden doubles. */
  onSummonTribeGainSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const arriver = params.arriver as ArenaBody | undefined;
    const tribe = str(params.tribe);
    if (!arriver || arriver.uid === arena.self.uid || (tribe && !arena.isTribe(arriver, tribe))) return;
    const g = gold(arena);
    arena.buffPermanent(arena.self, num(params.attack, 1) * g, num(params.health, 1) * g);
  },

  /** WAR COLT — "Rally: give the minion to the right +1/+2 for every Beast you played this game." The count is the
   *  run tally (`playedThisGame`), so it is the same number in the Shop and in a fight. Nothing to the right, or no
   *  Beast played yet = nothing happens. */
  rallyBuffRightPerTribePlayedGame(arena: EffectArena, params: Record<string, unknown>): void {
    const grant = warColtGrant(params, !!arena.self.golden, arena.playedThisGame?.(tallyTribes(params)) ?? 0);
    if (grant.attack <= 0 && grant.health <= 0) return;
    const line = arena.friends();
    const i = line.findIndex((m) => m.uid === arena.self.uid);
    const right = i >= 0 ? line[i + 1] : undefined;
    if (right) arena.buff(right, grant.attack, grant.health);
  },

  /** WAR COLT since 2026-12-11 (owner: "rally: give a Beast in hand +2/+2 for every Beast you played this turn", "this
   *  buff is permanent"). One seeded pick among the `tribe` minions in your hand (R-TARGET-07), which gains the whole
   *  lump (`warColtGrant`, the count being `playedThisTurn`: in a fight, the turn that fight ends). A hand buff, so it
   *  is permanent in both phases (`buffHand`, R-HAND-02). No such card in hand, or no Beast played this turn = nothing
   *  happens and no pick is drawn. */
  rallyBuffHandTribePerTribePlayedTurn(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    const grant = warColtGrant(params, !!arena.self.golden, Number(arena.playedThisTurn(tribe)) || 0);
    if (grant.attack <= 0 && grant.health <= 0) return;
    const pool = arena.handMinions().filter((m) => !tribe || arena.isTribe(m, tribe));
    if (pool.length === 0) return;
    arena.buffHand(arena.rng().pick(pool), grant.attack, grant.health);
  },

  /** KONG — "Rally: give your right-most Beast +8/+8." The right-most living `tribe` minion in board order, this
   *  body included when it is the one. Golden doubles. */
  rallyBuffRightmostTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    const pool = arena.friends().filter((m) => !tribe || arena.isTribe(m, tribe));
    const target = pool[pool.length - 1];
    if (!target) return;
    const g = gold(arena);
    arena.buff(target, num(params.attack, 8) * g, num(params.health, 8) * g);
  },

  /** BLOODMOON ALPHA — "After a friendly Beast attacks, give your Beasts +4/+6." A friendly `tribe` attacker (this
   *  body included) pays every living friendly `tribe` minion, the attacker and this body among them. A plain buff:
   *  combat-only in a fight, permanent from a Shop Rally. Golden doubles. The combat wrapper defers it to the end of
   *  the swing (`ctx.afterSwing`); this body is only the grant. */
  afterTribeAttackBuffTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    const tribe = str(params.tribe);
    if (!attacker || (tribe && !arena.isTribe(attacker, tribe))) return;
    const g = gold(arena);
    const a = num(params.attack, 4) * g;
    const h = num(params.health, 6) * g;
    for (const f of arena.friends()) if (!tribe || arena.isTribe(f, tribe)) arena.buff(f, a, h);
  },
};
