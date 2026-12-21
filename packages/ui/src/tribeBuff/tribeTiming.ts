/**
 * THE TRIBE BUFF EFFECTS, who plays which and when each ally is reached (R-TRIBE-BUFF-01, owner 2026-12-20: "I want to build all of
 * those into the game now"). Six looks took over from the shared recoloured ribbon: Dwarf, Demon, Spirit, Mech, Neutral minions and
 * the all-types minions ("Paragon"). Beast, Dragon, Undead, Kobold and Celestial keep the ribbon.
 *
 * Pure and picture-free: the beat clocks, the numbers and the tests read it with nothing drawn behind it.
 */
import { CARD_INDEX } from '@game/content';
import type { Tribe } from '@game/core';

export type TribeLook = 'dwarf' | 'demon' | 'spirit' | 'mech' | 'neutral' | 'paragon';
const LOOKS: ReadonlySet<string> = new Set<TribeLook>(['dwarf', 'demon', 'spirit', 'mech', 'neutral']);

/** The look a minion's buff plays, or null (its tribe keeps the ribbon, or the giver is not a minion). A minion printed as EVERY type is
 *  a Paragon; one an effect turned into every type (Anomaly Reactor, Rune of Unity) keeps its own tribe's look. */
export function lookOf(cardId: string | null | undefined): TribeLook | null {
  const def = cardId ? CARD_INDEX[cardId] : undefined;
  if (!def || def.spell || def.ruby) return null;
  if (def.universalTribe) return 'paragon';
  return LOOKS.has(def.tribe) ? (def.tribe as TribeLook) : null;
}

/** A card's frame width in the units everything here is measured in (the approved sketches'). */
export const TRIBE_CARD_W = 190;

/** ms at 1x from the buff to the moment it reaches an ally `gap` units along the row: that is when its number goes up. */
const HIT: Readonly<Record<TribeLook, readonly [number, number]>> = {
  dwarf: [170, 0.26],
  demon: [400, 0],
  spirit: [90, 0.42],
  mech: [350, 0.07],
  neutral: [270, 0.12],
  paragon: [190, 0.34],
};
export const tribeHitAt = (look: TribeLook, gap: number): number => HIT[look][0] + Math.abs(gap) * HIT[look][1];
/** No ally of a full row is reached later than this. */
export const TRIBE_LATEST_MS = 1000;
/** How long after its last ally is reached a play is gone. */
const TAIL: Readonly<Record<TribeLook, number>> = {
  dwarf: 860,
  demon: 720,
  spirit: 790,
  mech: 740,
  neutral: 580,
  paragon: 660,
};
export const tribeEndAt = (look: TribeLook, lastHit: number): number => lastHit + TAIL[look];

/** The colours an ally is lit in by an all-types giver: its own tribe's. */
export const TRIBE_SETS = ['gold', 'demon', 'spirit', 'mech', 'neutral', 'beast', 'dragon', 'kobold', 'undead', 'celestial'] as const;
export const setOf = (tribe: Tribe): number => Math.max(0, tribe === 'dwarf' ? 0 : TRIBE_SETS.indexOf(tribe));

/** Gains that belong to one buff arrive within this long of each other (ms) and share one play. Later ones are a new play over it. */
export const JOIN_MS = 60;
