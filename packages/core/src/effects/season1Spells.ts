import type { EffectArena } from './arena';

/**
 * ── SEASON 1 SPELLS (owner planner 2026-12-21, set 6, dev only) — the cross-phase bodies ─────────────────────────
 *
 * One body per rule, written against `EffectArena` so the Shop and combat run the SAME rule (the `arena.ts` contract).
 * The wrappers in `factories.ts` (combat, `resolveCombatSpellCast`) and `recruit.ts` (Shop) fold spell power into the
 * params and own the payload guards.
 */

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);

export const SEASON1_SPELL_EFFECTS = {
  /** BLOODLETTING — "Deal 1 damage to your minions, then give them +2/+2." One `woundAll` step over every friendly
   *  minion (R-WOUND-01: the hits, their damage-taken reactions, then the Health, then the Attack), so it is never
   *  lethal (the Health grant is at least the damage). A spell is cast once per cast: no Gilded repeat here, the
   *  caster's own multicast decides how many casts there are. */
  spellBuffAllWound(arena: EffectArena, params: Record<string, unknown>): void {
    const dmg = num(params.damage, 1);
    const hp = Math.max(dmg, num(params.health, 2));
    const atk = num(params.attack, 2);
    arena.tick(() => {
      const targets = arena.friends();
      arena.woundAll(targets, dmg, hp, atk > 0 ? () => { for (const f of targets) arena.buff(f, atk, 0); } : undefined);
    });
  },
};
