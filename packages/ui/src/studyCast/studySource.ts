/** WAS IT QUICK STUDY? (R-FX-QUICK-STUDY-01). A gain of spell power carries no name of its own, so this reads the records beside it. */
import type { CombatEvent } from '@game/core';
import { type RunState, runeFxAnchor } from '@game/sim';

export const QUICK_STUDY = 'quickstudy';
export interface ShopCast { uid?: string; cardId: string; at: { x: number; y: number } }

/** In the Shop. `cast`: the last spell you let go of, and where. Null: something else raised it. */
export function studyInShop(run: Pick<RunState, 'castFx' | 'spellPowerFxUid'>, cast: ShopCast | null): { by?: string; at?: ShopCast['at'] } | null {
  if (cast?.cardId === QUICK_STUDY && cast.uid !== undefined && cast.uid === run.spellPowerFxUid) return { at: cast.at };
  const src = run.castFx?.find((c) => c.spellId === QUICK_STUDY && c.phase === 'recruit')?.source;
  return src ? { by: src.kind === 'rune' ? runeFxAnchor(src.id) : src.uid } : null;
}

/** In a fight: the gain at `i` is logged as the spell resolves, and the line naming the spell comes right after it. */
export function studyInFight(events: readonly CombatEvent[], i: number): boolean {
  const gain = events[i], cast = events[i + 1];
  return gain?.type === 'sc' && /Spell Power$/.test(gain.text) && cast?.type === 'sc' && cast.spellId === QUICK_STUDY && cast.source === gain.source;
}
