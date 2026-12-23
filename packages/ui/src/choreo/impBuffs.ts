/**
 * WHICH BUFFS ARE IMP BUFFS (R-IMP-GRIN-01). "Give your Imps +X/+Y" logs one `buff` per living Imp and then one
 * `tribeAura` with `aura: 'imp'`, all stamped with the same step, effect key and card. A buff that only happens to land on an
 * Imp (Chef Raag's "give your minions", a spell) has no such aura, or is told apart by its target, and keeps its ribbon.
 * Read off the log once per fight.
 */
import type { CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';

type Stamped = { step?: number; key?: string; srcCard?: string };
const stampOf = (e: Stamped): string => `${e.step ?? ''}|${e.key ?? ''}|${e.srcCard ?? ''}`;
/** "Give your Imps +X/+Y this combat" (Rouge Rogue) never raises the run's Imp Aura, so it logs no aura. */
const COMBAT_ONLY = 'onImpAttackBuffImps';

const cache = new WeakMap<readonly CombatEvent[], ReadonlySet<string>>();
function impStamps(events: readonly CombatEvent[]): ReadonlySet<string> {
  let s = cache.get(events);
  if (!s) {
    const set = new Set<string>();
    for (const e of events) if (e.type === 'tribeAura' && e.aura === 'imp') set.add(stampOf(e));
    cache.set(events, s = set);
  }
  return s;
}
export const isImpCard = (cardId: string | undefined): boolean => !!cardId && CARD_INDEX[cardId]?.imp === true;

/** Does this buff come from an Imp buff? (The caller still checks that its target is an Imp.) */
export function fromImpBuff(e: CombatEvent, events: readonly CombatEvent[]): boolean {
  if (e.type !== 'buff') return false;
  return impStamps(events).has(stampOf(e)) || !!e.key?.includes(COMBAT_ONLY);
}

/** Does this stretch of the log buff an Imp with an Imp buff? */
export function buffsAnImp(events: readonly CombatEvent[], start: number, end: number, cardOf: ReadonlyMap<string, string>): boolean {
  for (let i = start; i < end; i++) {
    const e = events[i]!;
    if (e.type === 'buff' && isImpCard(cardOf.get(e.target)) && fromImpBuff(e, events)) return true;
  }
  return false;
}

/** The Imp Auras in this stretch that had no Imp to land on: nobody was buffed with the same stamp. */
export function lonelyImpAuras(events: readonly CombatEvent[], start: number, end: number, cardOf: ReadonlyMap<string, string>): Extract<CombatEvent, { type: 'tribeAura' }>[] {
  const out: Extract<CombatEvent, { type: 'tribeAura' }>[] = [];
  for (let i = start; i < end; i++) {
    const e = events[i]!;
    if (e.type !== 'tribeAura' || e.aura !== 'imp') continue;
    const stamp = stampOf(e);
    if (!events.some((b) => b.type === 'buff' && stampOf(b) === stamp && isImpCard(cardOf.get(b.target)))) out.push(e);
  }
  return out;
}

/** The combat flags of the runes that raise the Imp Aura themselves (R-RUNE-IMP-GRIN-01). */
const IMP_RUNES: ReadonlySet<string> = new Set(['runeCinderLedger']);
/** The flag of the rune this Imp Aura came from: its own fire is logged just before it, in the same step, on the same side. */
export function impRuneOf(events: readonly CombatEvent[], aura: Extract<CombatEvent, { type: 'tribeAura' }>): string | null {
  for (let i = events.indexOf(aura) - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.step !== aura.step) return null;
    if (e.type === 'questTrigger' && e.side === aura.side && IMP_RUNES.has(e.flag)) return e.flag;
  }
  return null;
}

/** The Shop's question, for a buff captured in an action that raised the run's Imp Aura: is its target an Imp on the board?
 *  (One in the hand keeps its ribbon.) */
export function grinsInShop(
  board: readonly { uid: string; cardId: string }[],
  ev: { targetUid: string; damage?: number; fromHeroPower?: true; ancient?: string },
): boolean {
  return !ev.damage && !ev.fromHeroPower && !ev.ancient && isImpCard(board.find((c) => c.uid === ev.targetUid)?.cardId);
}
