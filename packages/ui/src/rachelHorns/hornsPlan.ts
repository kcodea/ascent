/**
 * WHICH BUFFS ARE RAD RACHEL'S LIGHTNING HORNS (R-RACHEL-HORNS-01), read off a fight's log. Pure: no screen, no clock.
 *
 * Her reaction ("When a Demon deals damage, give your minions +2/+1") is one `buff` per minion she gives to, keyed
 * `RACHEL_KEY` and sourced on her (Ruinous Lord shares the key, so the card decides). The replay already splits a moment's
 * reactions into TICKS, one per landed hit (`reactionTicks`); every Rachel that fired on that hit is one fire of that tick.
 */
import type { CombatEvent } from '@game/core';
import { RACHEL_ID, RACHEL_KEY } from './hornsTiming';

/** One minion she gave to: how much (Attack + Health), and the log index of that buff. */
export interface RachelGift { target: string; gain: number; i: number }
/** One Rachel firing once. */
export interface RachelFire { source: string; gifts: RachelGift[] }

/** Is this buff her reaction? A spell or a Ruby that happens to leave her keeps its own effect. */
export function isRachelBuff(e: CombatEvent, cardIds: ReadonlyMap<string, string>): e is Extract<CombatEvent, { type: 'buff' }> {
  return e.type === 'buff' && e.key === RACHEL_KEY && e.from === undefined && e.spellId === undefined && !e.ruby
    && cardIds.get(e.source) === RACHEL_ID && (e.attack > 0 || e.health > 0);
}

/** Her fires in each tick (`ticks`: contiguous slices of the log, in order). A tick she did not fire in is an empty list. */
export function rachelFiresByTick(events: readonly CombatEvent[], ticks: readonly { start: number; end: number }[], cardIds: ReadonlyMap<string, string>): RachelFire[][] {
  return ticks.map((tk) => {
    const fires = new Map<string, RachelFire>();
    for (let i = tk.start; i < tk.end; i++) {
      const e = events[i];
      if (!e || !isRachelBuff(e, cardIds)) continue;
      const f = fires.get(e.source) ?? { source: e.source, gifts: [] };
      f.gifts.push({ target: e.target, gain: Math.max(0, e.attack) + Math.max(0, e.health), i });
      fires.set(e.source, f);
    }
    return [...fires.values()];
  });
}

/**
 * How many places along the row each minion is from the nearest Rachel that fired: the lightning leaves every one of them at once
 * and jumps one minion at a time, so a minion between two of them is struck once, by the nearer. `order`: the row, left to right.
 */
export function rowFar(order: readonly string[], rachels: readonly string[]): Map<string, number> {
  const at = rachels.map((r) => order.indexOf(r)).filter((i) => i >= 0);
  return new Map(order.map((uid, i) => [uid, at.length ? Math.min(...at.map((j) => Math.abs(i - j))) : i]));
}
