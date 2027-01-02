import type { CombatEvent } from '@game/core';
import { isTankerchief } from './forgeTiming';

/** COMBAT: the Tankerchiefs that raise themselves in this stretch of the log (R-TANKERCHIEF-FORGE-01), on either side. `cardAt`: what a
 *  minion is right now (one can become him mid-fight). A spell that lands on its own caster, or a Ruby, keeps its own effect. */
export function raisesHimself(m: { start: number; end: number }, events: readonly CombatEvent[], cardAt: (uid: string) => string | undefined): ReadonlySet<string> {
  const due = new Set<string>();
  for (let i = m.start; i < m.end; i++) {
    const e = events[i];
    if (e?.type === 'buff' && e.source === e.target && e.from === undefined && !e.ruby && e.spellId === undefined && isTankerchief(cardAt(e.target))) due.add(e.target);
  }
  return due;
}
