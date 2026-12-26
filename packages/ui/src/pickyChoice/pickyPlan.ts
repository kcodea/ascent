/**
 * PICKY DRAGON, "SAME AGAIN" (R-PICKY-SAME-AGAIN-01): its times, and what he picked. Nothing is drawn here and nothing is decided: the
 * fight's own events say which minion he copied the type of, and which card he got.
 */
import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';

export const CHOICE_ID = 'tribeschoice';
/** Every version of him (Season 1's is `s6_d3_choosey`). */
export const isPicky = (cardId: string | null | undefined): boolean => !!cardId && cardId.endsWith('d3_choosey');
const RALLY = 'factory:rallyCastNamedSpellOnRight:onAttack';

/** In ms at 1x. `hit` is the contact of his own swing; the rest is counted from there. */
export const PICK = {
  /** The edge lights up, and goes. */ edge: 90, lit: 260, dim: 560, dark: 820,
  /** The type lifts off as a card, and stands. */ lift: 300, up: 540,
  /** It turns edge-on, and the minion's card turns out of it. */ turn: 915, open: 1000,
  hit: 1140,
  /** The card is in the hand. A second one goes `step` later. */ land: 1370, step: 90,
  end: 1950,
} as const;

/** The pictures in `types.webp`, left to right. */
export const TYPES = ['back', 'beast', 'demon', 'dragon', 'dwarf', 'kobold', 'mech', 'undead', 'spirit', 'celestial'] as const;
/** Which picture a minion's type is. The plain card for a type with no picture of its own. */
export const typeCell = (cardId: string | null | undefined): number => Math.max(0, TYPES.indexOf((CARD_INDEX[cardId ?? '']?.tribe ?? 'back') as (typeof TYPES)[number]));

/** One card he picked. `key` names the card as it reaches the hand. */
export interface Pick { key: string; side: 'player' | 'enemy'; from: string }
type ToHand = Extract<CombatEvent, { type: 'toHand' }>;
/** The name a card goes by on its way to the hand. */
export const pickKey = (side: string, uid: string | undefined, i: number): string => `${side}:${uid || `g${i}`}`;

/** The card at `i` came from his Rally. */
export const isPickAt = (events: readonly CombatEvent[], i: number): boolean => {
  const e = events[i];
  return e?.type === 'toHand' && e.key === RALLY && isPicky(e.srcCard);
};

/** Everything he picks from `from` up to `to`: the line after each card names the minion whose type it was. */
export function picksIn(events: readonly CombatEvent[], from: number, to: number): { picker: string; picks: Pick[] }[] {
  const by = new Map<string, Pick[]>();
  for (let i = from; i < to; i++) {
    if (!isPickAt(events, i)) continue;
    const e = events[i] as ToHand;
    let target: string | undefined;
    for (let j = i + 1; j < events.length && j < i + 8 && target === undefined; j++) {
      const n = events[j]!;
      if (n.type === 'sc' && n.spellId === CHOICE_ID && n.source === e.source) target = n.target;
    }
    if (!target || !e.source) continue;
    const list = by.get(e.source);
    const pick: Pick = { key: pickKey(e.side, e.uid, i), side: e.side, from: target };
    if (list) list.push(pick); else by.set(e.source, [pick]);
  }
  return [...by].map(([picker, picks]) => ({ picker, picks }));
}

/** Which of YOUR cards gained in this fight he picked: their place among the ones the hand shows, and the name of each. `mine`: is this event
 *  your own board's (Duos). */
export function pickedGrants(events: readonly CombatEvent[], mine: (i: number) => boolean): ReadonlyMap<number, string> {
  const out = new Map<number, string>();
  let n = 0;
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.type !== 'toHand' || e.side !== 'player' || !mine(i) || !CARD_INDEX[e.cardId]) continue;
    if (isPickAt(events, i)) out.set(n, pickKey('player', e.uid, i));
    n++;
  }
  return out;
}
