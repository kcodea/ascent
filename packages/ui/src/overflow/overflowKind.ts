/**
 * WHICH PAYOFF AN OVERFLOW CARD PLAYS (R-SQUATIMUS-WRAITHS-01, R-OVERFLOW-PICKS-01). Pure. Every one of them shares the opening (`wraithDraw.ts`):
 *   all   Squatimus: he slams and waves of light roll along the row (`squatDraw.ts`).
 *   pick  Bicycle Bob, Flowing Monk: a ribbon of light arcs to each minion they picked (`pickDraw.ts`).
 *   self  a card whose Overflow only ever buffs ITSELF: the magic winds in round it (`pickDraw.ts`). No live card does this yet, so it
 *         is chosen by what the Overflow did, never by a card's name.
 * Any other Overflow card keeps the look it has (null).
 */
import { CARD_INDEX, season1ForkBase } from '@game/content';
import { SQUATIMUS_ID } from './overflowTiming';

export type PayKind = 'all' | 'pick' | 'self';
const BY_CARD: Readonly<Record<string, PayKind>> = { [SQUATIMUS_ID]: 'all', u3_bicyclebob: 'pick', monk: 'pick', s6_u_loxley: 'pick' }; // Loxley (Season 1): picks the 2 highest-Health minions

/** The Overflow effects that reach past the card itself. One of these is never "itself only", not even when it is the last minion
 *  standing and so the only one there was to buff. A new one has to be added here (the test walks every card). */
export const REACHES_OTHERS: ReadonlySet<string> = new Set(['overflowBuffAllPermanent', 'overflowBuffRandom', 'overflowBuffRandomTribePerPlayed', 'overflowGrowUndeadAura', 'onSummonOverflowBuffTribe']);

/** `onlyItself`: every gain this card's Overflow gave landed on the card itself. */
export function payKind(cardId: string | undefined, onlyItself: boolean): PayKind | null {
  if (cardId === undefined) return null;
  const known = BY_CARD[cardId] ?? BY_CARD[season1ForkBase(cardId)]; // a Season 1 fork plays its base card's picture
  if (known) return known;
  const own = onlyItself ? (CARD_INDEX[cardId]?.effects ?? []).filter((e) => e.on === 'summonOverflow') : [];
  return own.length > 0 && own.every((e) => !REACHES_OTHERS.has(e.do)) ? 'self' : null;
}

/** A RUNE THAT PAYS FOR AN OVERFLOW (R-RUNE-OVERFLOW-FX-01, owner 2026-12-23: Crowded Crypt "doesnt trigger the squatimus overflow
 *  effect"). It buffs the whole board, so it pays with Squatimus's waves. It is no minion: its giver name is `rune:` and then its id (the
 *  Shop, End of Turn) or its combat flag (a fight), and the magic goes to its badge. */
const RUNE = 'rune:';
export const runeGiver = (key: string): string => RUNE + key;
export const isRuneGiver = (uid: string): boolean => uid.startsWith(RUNE);
export const runeOfGiver = (uid: string): string => uid.slice(RUNE.length);
/** The combat flags of the runes that do. */
export const RUNE_PAYS: ReadonlySet<string> = new Set(['runeOverflow']);

export interface Payer { uid: string; kind: PayKind }
/** The cards among these gifts that have a payoff here, in the order the game paid them. */
export function payersOf(gifts: readonly { giver: string; cardId: string | undefined; to: string }[]): Payer[] {
  const seen = new Map<string, { cardId: string | undefined; only: boolean }>();
  for (const g of gifts) { const s = seen.get(g.giver); if (s) s.only &&= g.to === g.giver; else seen.set(g.giver, { cardId: g.cardId, only: g.to === g.giver }); }
  return [...seen].flatMap(([uid, s]) => { const kind = isRuneGiver(uid) ? 'all' : payKind(s.cardId, s.only); return kind ? [{ uid, kind }] : []; });
}
