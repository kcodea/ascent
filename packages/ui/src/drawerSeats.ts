/**
 * WHO SITS IN THE FOUR EQUIPMENT DRAWERS (Casey 2026-12-30: "what if we had 4 sockets on the left side? ... we would then need to cap
 * equip or have like.. an intelligent way of cycling out equipment like equipment with the minions on board would stay but if you
 * cycle, it would be like...first in last out kind of thing?"). A test of the rule on the screen only: the run still holds
 * everything, so nothing here changes the game's own rules.
 *
 *  1. Equipment whose minion is on your board stays, and so does a rune's.
 *  2. When a new one needs a drawer and all four are taken, one with no minion leaves: a used one first, then by `EvictOrder`.
 *  3. If all four still have their minion, one you already used this turn steps aside and comes back when there is room.
 *  4. If none of that frees a drawer, the new one waits. Sell its minion while it waits and it is lost.
 *  A drawer keeps its place: nothing slides up or down when another leaves.
 */
import { useSyncExternalStore } from 'react';
import type { EquipItem } from './equipItems';

export const DRAWERS = 4;
/** Which one with no minion leaves first. `newest` is first in, last out; `oldest` is first in, first out. */
export type EvictOrder = 'newest' | 'oldest';

export interface Seating { slots: readonly ({ id: string; seq: number } | null)[]; gone: readonly string[]; waiting: readonly string[]; seq: number; wave: number }
export const EMPTY_SEATING: Seating = { slots: Array.from({ length: DRAWERS }, () => null), gone: [], waiting: [], seq: 0, wave: -1 };
type Held = Pick<EquipItem, 'id' | 'uses' | 'stays'>;

/** The next seating after any change to what you hold. Pure, and the same input twice changes nothing. */
export function seatDrawers(prev: Seating, items: readonly Held[], wave: number, order: EvictOrder): Seating {
  const held = new Map(items.map((it) => [it.id, it]));
  const slots = prev.slots.map((s) => (s && held.has(s.id) ? s : null));
  // One that left stays away for the turn, unless its minion comes back.
  const gone = new Set(wave === prev.wave ? prev.gone.filter((id) => held.has(id) && !held.get(id)!.stays) : []);
  const waiting: string[] = [];
  let seq = prev.seq;
  for (const it of items) {
    if (gone.has(it.id) || slots.some((s) => s?.id === it.id)) continue;
    let at = slots.indexOf(null);
    if (at < 0 && it.stays && it.uses > 0) {
      const leave = slots
        .map((s, i) => ({ i, seq: s!.seq, it: held.get(s!.id)! }))
        .filter((s) => !s.it.stays || s.it.uses === 0)
        .sort((a, b) => Number(a.it.stays) - Number(b.it.stays) || Number(a.it.uses > 0) - Number(b.it.uses > 0) || (order === 'newest' ? b.seq - a.seq : a.seq - b.seq))[0];
      if (leave) { if (!leave.it.stays) gone.add(leave.it.id); at = leave.i; }
    }
    if (at >= 0) slots[at] = { id: it.id, seq: seq++ };
    else if (!it.stays) gone.add(it.id);
    else if (it.uses > 0) waiting.push(it.id);
  }
  return { slots, gone: [...gone], waiting, seq, wave };
}

// The test bar's switch for rule 2.
let evict: EvictOrder = 'newest';
const listeners = new Set<() => void>();
export function setEvictOrder(o: EvictOrder): void { evict = o; listeners.forEach((l) => { l(); }); }
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useEvictOrder = (): EvictOrder => useSyncExternalStore(subscribe, () => evict, () => evict);
