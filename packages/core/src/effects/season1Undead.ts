import type { EffectArena } from './arena';

/**
 * ── SEASON 1 UNDEAD (owner planner 2026-12-21): the cross-phase bodies the season's Undead add ─────────────
 *
 * One body per effect, written against `EffectArena` like everything in `arena.ts`, so the Shop and combat run the same
 * sentence. Kept in its own module so the season's shared-file edits stay one-line wrappers (combat: `factories.ts`,
 * Shop: `sim/recruit.ts`, both under "SEASON 1 UNDEAD").
 */

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * WASTER's loop guard. Its Health is a stat gain, and other effects answer a stat gain with Attack (Flashover answers
 * Health with Attack), which Waster would answer again. While a Waster grant is landing, no Waster reacts. The callers
 * also land the grant under Flashover's own guard, so a Flashover never answers it either: one hop each way.
 */
let attackToHealthDepth = 0;
export function withAttackToHealth<T>(run: () => T): T {
  attackToHealthDepth += 1;
  try { return run(); } finally { attackToHealthDepth -= 1; }
}
/** True while a Waster grant is landing. */
export const attackToHealthLanding = (): boolean => attackToHealthDepth > 0;

/** The marker Waster carries (`on: 'passive'`), read by both phases' stat-gain hooks (`ctx.buff`, `addBuff`). */
export const ATTACK_TO_HEALTH_EFFECT = 'tribeAttackGainAlsoHealth';

/**
 * How much Health a board minion gets per point of Attack it gains, from the Wasters standing on `bodies`: one per copy,
 * two for a Gilded one, for the copies whose `tribe` (default Undead) the gainer belongs to. 0 = no Waster covers it.
 * `effectsOf` reads a body's live effect list (combat: the instance's; Shop: the printed def's).
 */
export function attackToHealthRate<T extends { golden?: boolean }>(
  bodies: readonly T[],
  effectsOf: (body: T) => readonly { do: string; params?: Record<string, unknown> }[],
  gainerIsTribe: (tribe: string) => boolean,
): number {
  let rate = 0;
  for (const b of bodies) {
    for (const e of effectsOf(b)) {
      if (e.do !== ATTACK_TO_HEALTH_EFFECT) continue;
      if (gainerIsTribe(str(e.params?.tribe) || 'undead')) rate += b.golden ? 2 : 1;
    }
  }
  return rate;
}

/**
 * HUSK's per-fight memory: the combat-hand uids of the minions its Avenge got THIS fight, per body. Keyed by the combat
 * body object (a fresh one every fight), so nothing leaks between fights or between the two sides.
 */
const huskHeld = new WeakMap<object, string[]>();
export function huskRemember(body: object, uid: string): void {
  const list = huskHeld.get(body);
  if (list) list.push(uid); else huskHeld.set(body, [uid]);
}
export function huskHeldOf(body: object): readonly string[] {
  return huskHeld.get(body) ?? [];
}

export const SEASON1_UNDEAD_EFFECTS = {
  /** GULAAG — "Echo: give your Undead Aura +2 Attack. Gives double in the Shop." The Deathswarmer channel
   *  (`grantUndeadAttackAura`: every Undead on board and in hand, and every future one); `shopTimes` multiplies it in the
   *  Shop phase (a Shop Echo: a destroy, an End of Turn re-fire), the Huntsman convention. Golden doubles. */
  deathrattleBuffUndeadAttack(arena: EffectArena, params: Record<string, unknown>): void {
    const m = (arena.self.golden ? 2 : 1) * (arena.phase === 'shop' ? num(params.shopTimes, 1) : 1);
    const a = num(params.amount, 2) * m;
    if (a > 0) arena.grantUndeadAttackAura(a);
  },
};

/** Black Ice's passive marker: "this minion has Taunt while Warded" (read by the combat sim's Ward-Taunt sync). */
export const WARD_TAUNT_EFFECT = 'tauntWhileWarded';

/** MORT (Season 1, R-S6-MORT-01): "Summons 1 more for every 2 Morts that died this game." The count of dead Morts is a
 *  run-wide `cardBuffs` key that is no card's id (`params.deathTally`), fed by his own `cardDeathScaler` marker at every
 *  death site in both phases, like Grim's. Any Morts, any fights, any Shop deaths. The ONE read for the effect and the
 *  text: null for every other card. `more` is before Gilded, which doubles the total. */
export function deathTallySummon(params: Record<string, unknown> | undefined, cardBuffs: Readonly<Record<string, { attack: number; health: number }>> | undefined, dyingUncounted = false): { count: number; deaths: number; per: number; more: number } | null {
  const key = params?.deathTally;
  if (typeof key !== 'string') return null;
  const per = typeof params?.deathsPer === 'number' ? params.deathsPer : 1;
  const deaths = Math.max(0, cardBuffs?.[key]?.attack ?? 0) + (dyingUncounted ? 1 : 0);
  const more = Math.floor(deaths / per);
  return { count: (typeof params?.count === 'number' ? params.count : 1) + more, deaths, per, more };
}
