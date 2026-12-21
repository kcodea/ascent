import type { CombatEvent } from '@game/core';

/** A buff to the Shop's minions earned in a fight, as the engine narrates it: `+4/+4 Shop` for all of them, `+3/+3 next Shop (x2)`
 *  for all of the next Shop, twice over, `+6/+3 right-most Shop minion` for one (R-SHOP-STIR-02). */
export interface ShopNote { uid: string; one: boolean; attack: number; health: number }
const NOTE = /^\+(-?\d+)\/\+(-?\d+) (?:(right-most Shop minion)|(?:next )?Shop(?: \(x(\d+)\))?)$/;
export function shopNoteOf(e: CombatEvent | undefined): ShopNote | null {
  const m = e?.type === 'sc' && e.source && e.text ? NOTE.exec(e.text) : null;
  if (!m || e?.type !== 'sc') return null;
  const times = Number(m[4] ?? 1), attack = Number(m[1]) * times, health = Number(m[2]) * times;
  return attack > 0 || health > 0 ? { uid: e.source, one: !!m[3], attack, health } : null;
}
