import type { EffectArena } from './arena';
import { pickAutoTarget } from './arena';

/**
 * ── THE OUTSKIRTS 32, DEMONS + DRAGONS (owner batch 2026-11-29): the cross-phase effect bodies ─────────────────
 *
 * One body per effect, written against `EffectArena` like everything in `arena.ts`, so the Shop and combat run the
 * same sentence. Kept in its own module (the batch's shared-file edits are one-line wrappers). The combat wrappers are
 * in `factories.ts`, the Shop wrappers in `sim/recruit.ts`, both under "THE OUTSKIRTS 32, DEMONS + DRAGONS".
 */

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * HELLFIRE TYRANT's loop guard. Its volley is damage, and a Hellfire Tyrant answers damage, so two Tyrant boards
 * would answer each other three hits for one, without end. The rule, both sides: while a Tyrant volley's hits are
 * landing, no Hellfire Tyrant reacts to them. Only the hits themselves are covered: a death the volley causes
 * resolves after it, so an Echo that then damages a Demon is answered as usual. Module-scoped and synchronous,
 * always unwound in `finally` (the `runVaultPulse` shape).
 */
let retaliateDepth = 0;
export function withRetaliateHits<T>(run: () => T): T {
  retaliateDepth += 1;
  try { return run(); } finally { retaliateDepth -= 1; }
}
/** True while a Hellfire Tyrant volley's hits are landing. */
export const retaliateHitsLanding = (): boolean => retaliateDepth > 0;

/**
 * FLASHOVER's loop guard. The Attack it gives is a stat gain, and other effects answer an Attack gain with Health (the
 * Rune of the Anvil on a body that is both a Dwarf and a Dragon), which Flashover would answer again. While a
 * Flashover grant is landing, no Flashover reacts. Shared by both phases' hooks.
 */
let healthToAttackDepth = 0;
export function withHealthToAttack<T>(run: () => T): T {
  healthToAttackDepth += 1;
  try { return run(); } finally { healthToAttackDepth -= 1; }
}
/** True while a Flashover grant is landing. */
export const healthToAttackLanding = (): boolean => healthToAttackDepth > 0;

/** The marker Flashover's becomes-form carries (`on: 'passive'`), read by both phases' stat-gain hooks. */
export const HEALTH_TO_ATTACK_EFFECT = 'tribeHealthGainAlsoAttack';
/** The marker Pit Lord carries (`on: 'passive'`), read by the simulator after one of its swings resolves. */
export const AFTER_ATTACK_VOLLEY_EFFECT = 'afterAttackDamageAllEnemies';

/**
 * How much Attack a board minion gets per point of Health it gains, from the Flashovers standing on `bodies`: one per
 * copy, two for a Gilded one, for the copies whose `tribe` the gainer belongs to. 0 = no Flashover covers it.
 * `effectsOf` reads a body's live effect list (combat: the instance's, so an evolved body counts from the moment it
 * evolves; Shop: the printed def's).
 */
export function healthToAttackRate<T extends { golden?: boolean }>(
  bodies: readonly T[],
  effectsOf: (body: T) => readonly { do: string; params?: Record<string, unknown> }[],
  gainerIsTribe: (tribe: string) => boolean,
): number {
  let rate = 0;
  for (const b of bodies) {
    for (const e of effectsOf(b)) {
      if (e.do !== HEALTH_TO_ATTACK_EFFECT) continue;
      if (gainerIsTribe(str(e.params?.tribe) || 'dragon')) rate += b.golden ? 2 : 1;
    }
  }
  return rate;
}

export const OUTSKIRTS_DD_EFFECTS = {
  /** SPARK — Echo: cast the NAMED spell for real on a random OTHER friendly `tribe` minion (one seeded draw off the
   *  phase's stream, R-TARGET-07; never the caster, R-TARGET-03). No such minion, nothing is cast. Golden = two casts
   *  on that minion (inside `castNamedSpellOn`). The caster is usually dead in combat, which the verb is told. */
  deathrattleCastNamedSpellOnRandomTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    const pool = arena.friends().filter((m) => m.uid !== arena.self.uid && (!tribe || arena.isTribe(m, tribe)));
    const pick = pickAutoTarget(arena.rng(), pool);
    if (!pick) return;
    arena.castNamedSpellOn(str(params.spellId), pick, true);
  },

  /** SPARKSCALE — Rally: cast the NAMED spell for real on this body. Golden = two casts. */
  rallyCastNamedSpellOnSelf(arena: EffectArena, params: Record<string, unknown>): void {
    arena.castNamedSpellOn(str(params.spellId), arena.self);
  },

  /** SUNSCALE — a Shout fired on your side: this body gains +(a + tally)/+(h + tally), the tally being this copy's
   *  improve total (`summonBonus`, raised in the Shop by `cardsPlayedImproveSelf`). Golden doubles the whole gain. */
  onBattlecryBuffSelfImproving(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const tally = Math.max(0, arena.self.summonBonus ?? 0);
    arena.buff(arena.self, (num(params.attack, 1) + tally) * g, (num(params.health, 1) + tally) * g);
  },
};
