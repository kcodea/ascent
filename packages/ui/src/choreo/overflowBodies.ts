import type { CombatEvent } from '@game/core';
import { RUNE_PAYS, runeGiver } from '../overflow/overflowKind';

/**
 * WHICH BODY HAD NO ROOM (R-SQUATIMUS-WRAITHS-01). The engine logs an `overflow` marker right before what the Overflow watchers do
 * about it. It is presentation only and must never be a beat of its own, so the replay drops it (`stripOverflows`) and pins the body
 * to every buff that answers it. `overflowOf` reads it back when those buffs play. A log from before the marker has no pins, and its
 * buffs play as they always did.
 */
export interface NoRoom { /** Which one of the fight: buffs that answer the same body share it. */ n: number; /** Which Echo (or other summon) it came with: every body with no room in one go shares it. */ echo: number; cardId: string; golden: boolean; side: 'player' | 'enemy'; /** The body that summoned it. */ source?: string; /** A RUNE gave this buff: its combat flag. */ rune?: string }
/** Who gave a pinned buff: the minion, or the rune (`runeGiver`). */
export const overflowGiver = (e: Extract<CombatEvent, { type: 'buff' }>, b: NoRoom): string => (b.rune ? runeGiver(b.rune) : e.source);

const PINS = new WeakMap<CombatEvent, NoRoom>();
/** A watcher's own "I improved" note (Flowing Monk logs one after each body). Between two of its payouts it would cut one Overflow into
 *  several beats, so it rides along with the gifts it followed (`combatBeats.isRider`) and only its counter moves. A paying rune's own
 *  fire (R-RUNE-OVERFLOW-FX-01) rides the same way: its badge still lights, on the beat the bodies leap. */
const TALLIES = new WeakSet<CombatEvent>();
export const isOverflowTally = (e: CombatEvent): boolean => TALLIES.has(e);

/** What the engine calls a rune's Overflow buff (`placeSummon`). */
const RUNE_LABEL = 'Overflow';
/** What ends one body's answers: anything but the buffs (and the riders among them) the watchers just gave. */
const ENDS = new Set<CombatEvent['type']>(['summon', 'death', 'attack', 'echoAgain', 'dmg']);

export function stripOverflows(events: CombatEvent[]): CombatEvent[] {
  if (!events.some((e) => e.type === 'overflow')) return events;
  const out: CombatEvent[] = [];
  let body: NoRoom | null = null, rune: { flag: string; step: number | undefined } | null = null, n = 0, echo = -1, open = false;
  const gave = new Set<string>(); // who has answered this body
  for (const e of events) {
    if (e.type === 'overflow') { if (!open) { echo += 1; open = true; } body = { n: n++, echo, cardId: e.cardId, golden: e.golden === true, side: e.side, ...(e.source ? { source: e.source } : {}) }; gave.clear(); rune = null; continue; }
    if (ENDS.has(e.type)) { body = null; open = false; rune = null; }
    if (body && e.type === 'questTrigger') { rune = RUNE_PAYS.has(e.flag) && e.side === body.side ? { flag: e.flag, step: e.step } : null; if (rune) TALLIES.add(e); }
    // The rune's own buffs name no body: their source is its label.
    if (body && e.type === 'buff') { PINS.set(e, rune && e.step === rune.step && e.source === RUNE_LABEL ? { ...body, rune: rune.flag } : body); gave.add(e.source); }
    if (body && e.type === 'improve' && gave.has(e.target)) TALLIES.add(e);
    out.push(e);
  }
  return out;
}

export const overflowOf = (event: CombatEvent | undefined): NoRoom | undefined => (event ? PINS.get(event) : undefined);

/** A reorder that swaps an event for a copy keeps its body. */
export function keepOverflow(from: CombatEvent, to: CombatEvent): void {
  const body = PINS.get(from);
  if (body) PINS.set(to, body);
  if (TALLIES.has(from)) TALLIES.add(to);
}
