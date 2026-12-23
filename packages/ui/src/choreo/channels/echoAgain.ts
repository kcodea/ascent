/**
 * SYLUS MAKES AN ECHO GO OFF AGAIN (R-SYLUS-ECHO-AGAIN-01): reading the engine's `echoAgain` markers out of a log. Each marker is
 * its own moment, and whatever that repeat does follows it. Pure.
 */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../compile';
import { defenderOf, ownStrikeAt } from './rallyFired';

type EchoAgainEvent = Extract<CombatEvent, { type: 'echoAgain' }>;

/** The repeat a moment IS, or null. */
export const echoAgainOf = (m: Moment | undefined): EchoAgainEvent | null => (m?.primary.type === 'echoAgain' ? m.primary : null);

/** Is a repeat ahead of this swing's own strike? Then the attacker holds its pose until it has played, like a Shout re-fire
 *  (`shoutsAheadOf`). */
export function echoAgainAheadOf(moment: Moment, events: CombatEvent[], attackerUid: string | null): boolean {
  if (attackerUid === null) return false;
  for (let i = moment.end; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'attack' || ownStrikeAt(events, i, attackerUid, defenderOf(moment))) return false;
    if (e.type === 'echoAgain') return true;
  }
  return false;
}

/** The next repeat of `uid`'s Echo after `at` (its index), or the end of the log: what the Echo does before that is not the repeat's. */
export function nextEchoAgain(events: CombatEvent[], at: number, uid: string): number {
  for (let i = at + 1; i < events.length; i++) { const e = events[i]!; if (e.type === 'echoAgain' && e.target === uid) return i; }
  return events.length;
}

/** Was `uid` dead when the log reached `at`? (A body that Rises is dead until it returns.) */
export function fallenAt(events: CombatEvent[], at: number, uid: string): boolean {
  for (let i = at - 1; i >= 0; i--) { const e = events[i]!; if (e.type === 'death' && e.target === uid) return true; if (e.type === 'reborn' && e.target === uid) return false; }
  return false;
}

const lastMemo = new WeakMap<CombatEvent[], Map<string, number>>();
/** uid -> where its Echo's LAST repeat starts. Its body keeps its place on the board until then. Per fight, memoised. */
export function lastEchoAgainOf(events: CombatEvent[]): Map<string, number> {
  let m = lastMemo.get(events);
  if (m) return m;
  m = new Map();
  for (let i = 0; i < events.length; i++) { const e = events[i]!; if (e.type === 'echoAgain') m.set(e.target, i); }
  lastMemo.set(events, m);
  return m;
}
