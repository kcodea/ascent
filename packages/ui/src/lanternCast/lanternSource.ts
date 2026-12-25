/** WAS IT LANTERN OF SOULS? (R-FX-LANTERN-SOULS-01). A rise of the Undead Aura does not name its spell, so this reads the records beside it. */
import type { CombatEvent } from '@game/core';
import { type RunState, runeFxAnchor } from '@game/sim';

export const LANTERN_ID = 'lanternofsouls';
/** A spell you let go of, and when. */
export interface HandCast { cardId: string; at: { x: number; y: number }; when: number }
/** A cast's own rise is shown in the same moment: past this it belongs to something later. */
export const HAND_CAST_MS = 400;

/** In the Shop. Null: something else raised the Aura. */
export function lanternInShop(run: Pick<RunState, 'castFx'>, cast: HandCast | null, now: number): { by?: string; at?: HandCast['at'] } | null {
  if (cast?.cardId === LANTERN_ID && now - cast.when < HAND_CAST_MS) return { at: cast.at };
  const src = run.castFx?.find((c) => c.spellId === LANTERN_ID && c.phase === 'recruit')?.source;
  return src ? { by: src.kind === 'rune' ? runeFxAnchor(src.id) : src.uid } : null;
}

/** In a fight: the rise at `i` is logged as the spell resolves, and the line naming the spell and its caster comes after its buffs. */
export function lanternInFight(events: readonly CombatEvent[], i: number): string | null {
  for (let j = i + 1; j < events.length && j < i + 60; j++) {
    const e = events[j]!;
    if (e.type === 'tribeAura' || e.type === 'attack' || e.type === 'death') return null;
    if (e.type === 'sc' && e.spellId) return e.spellId === LANTERN_ID ? e.source : null;
  }
  return null;
}
