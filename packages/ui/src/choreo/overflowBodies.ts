import type { CombatEvent } from '@game/core';

/**
 * WHICH BODY HAD NO ROOM (R-SQUATIMUS-WRAITHS-01). The engine logs an `overflow` marker right before what the Overflow watchers do
 * about it. It is presentation only and must never be a beat of its own, so the replay drops it (`stripOverflows`) and pins the body
 * to every buff that answers it. `overflowOf` reads it back when those buffs play. A log from before the marker has no pins, and its
 * buffs play as they always did.
 */
export interface NoRoom { /** Which one of the fight: buffs that answer the same body share it. */ n: number; /** Which Echo (or other summon) it came with: every body with no room in one go shares it. */ echo: number; cardId: string; golden: boolean; side: 'player' | 'enemy'; /** The body that summoned it. */ source?: string }

const PINS = new WeakMap<CombatEvent, NoRoom>();

/** What ends one body's answers: anything but the buffs (and the riders among them) the watchers just gave. */
const ENDS = new Set<CombatEvent['type']>(['summon', 'death', 'attack', 'echoAgain', 'dmg']);

export function stripOverflows(events: CombatEvent[]): CombatEvent[] {
  if (!events.some((e) => e.type === 'overflow')) return events;
  const out: CombatEvent[] = [];
  let body: NoRoom | null = null, n = 0, echo = -1, open = false;
  for (const e of events) {
    if (e.type === 'overflow') { if (!open) { echo += 1; open = true; } body = { n: n++, echo, cardId: e.cardId, golden: e.golden === true, side: e.side, ...(e.source ? { source: e.source } : {}) }; continue; }
    if (ENDS.has(e.type)) { body = null; open = false; }
    if (body && e.type === 'buff') PINS.set(e, body);
    out.push(e);
  }
  return out;
}

export const overflowOf = (event: CombatEvent | undefined): NoRoom | undefined => (event ? PINS.get(event) : undefined);

/** A reorder that swaps an event for a copy keeps its body. */
export function keepOverflow(from: CombatEvent, to: CombatEvent): void {
  const body = PINS.get(from);
  if (body) PINS.set(to, body);
}
