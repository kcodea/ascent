/**
 * THE TRIBE BUFF EFFECTS, who plays which and when each ally is reached (R-TRIBE-BUFF-01, owner 2026-12-20: "I want to build all of
 * those into the game now"). These took over from the shared recoloured ribbon for Dwarf, Demon, Spirit, Mech and Neutral minions and
 * the all-types ones ("Paragon"), then (2026-12-21) for Dragons and Beasts, and (2026-12-22) for Undead. Kobold and Celestial keep the ribbon.
 *
 * Pure and picture-free: the beat clocks, the numbers and the tests read it with nothing drawn behind it.
 */
import { CARD_INDEX } from '@game/content';
import type { Tribe } from '@game/core';
import { CORE_ID, type CoreGift } from '@game/sim';
import { isWhipGiver } from '../spinWhip/whipTiming';

export type TribeLook = 'dwarf' | 'demon' | 'spirit' | 'mech' | 'neutral' | 'paragon' | 'uncoil' | 'softBreath' | 'packRun' | 'greenLights' | 'emerge' | 'soulDive'
  | 'coreWave' | 'coreRally' | 'coreEcho' | 'coreGlass' | 'coreMirror' | 'coreGiant' | 'coreBorn';

// ── WHO PLAYS WHAT: the one place that decides it ──
/** What every minion of a tribe plays. A tribe that is not here keeps the ribbon.
 *  To switch all Dragons to the spare: `dragon: 'softBreath'`. All Beasts: `beast: 'greenLights'`. */
export const TRIBE_LOOK: Readonly<Partial<Record<Tribe, TribeLook>>> = {
  dwarf: 'dwarf', demon: 'demon', spirit: 'spirit', mech: 'mech', neutral: 'neutral', dragon: 'uncoil', beast: 'packRun', undead: 'soulDive',
};
/** A card that plays another look than its tribe's. To give one Dragon the spare: `d2_someone: 'softBreath'`. Any look fits any card. */
export const CARD_LOOK: Readonly<Record<string, TribeLook>> = {
  b2_armadiyo: 'greenLights',
};
/** What The Shard Weaver's Core plays, by which of its powers gave it (R-FX-CORE-GIFTS-01). */
export const CORE_LOOK: Readonly<Record<CoreGift, TribeLook>> = { wave: 'coreWave', rally: 'coreRally', echo: 'coreEcho', glass: 'coreGlass', mirror: 'coreMirror', giant: 'coreGiant' };
/** DEV ONLY (Dev menu, "Tribe buff looks"): what a tribe plays instead while it is being tried out. Always empty in a player build. */
export const TRIAL_LOOK: Partial<Record<Tribe, TribeLook>> = {};

/** The look a minion's buff plays, or null (its tribe keeps the ribbon, or the giver is not a minion). A minion printed as EVERY type is
 *  a Paragon; one an effect turned into every type (Anomaly Reactor, Rune of Unity) keeps its own tribe's look. */
export function lookOf(cardId: string | null | undefined, core?: CoreGift): TribeLook | null {
  if (cardId === CORE_ID) return CORE_LOOK[core ?? 'wave'];
  const def = cardId ? CARD_INDEX[cardId] : undefined;
  if (!def || def.spell || def.ruby || isWhipGiver(def.id)) return null; // Spinetail's buff is his Spin Whip (R-SPINETAIL-WHIP-01)
  if (def.universalTribe) return 'paragon';
  return (import.meta.env?.DEV ? TRIAL_LOOK[def.tribe] : undefined) ?? CARD_LOOK[def.id] ?? TRIBE_LOOK[def.tribe] ?? null;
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
  uncoil: [300, 0.15],
  softBreath: [170, 0.24],
  packRun: [290, 0.17],
  greenLights: [230, 0],
  emerge: [130, 0.12], // no minion's: a helpful Refresh (`refreshWarble.ts`)
  soulDive: [390, 0.13],
  coreWave: [80, 0.74],
  coreRally: [250, 0.28],
  coreEcho: [560, 0],
  coreGlass: [530, 0],
  coreMirror: [560, 0],
  coreGiant: [380, 0],
  coreBorn: [380, 0],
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
  uncoil: 690,
  softBreath: 480,
  packRun: 660,
  greenLights: 620,
  emerge: 560,
  soulDive: 700,
  coreWave: 780,
  coreRally: 780,
  coreEcho: 780,
  coreGlass: 780,
  coreMirror: 780,
  coreGiant: 680,
  coreBorn: 780,
};
export const tribeEndAt = (look: TribeLook, lastHit: number): number => lastHit + TAIL[look];

/** The colours an ally is lit in by an all-types giver: its own tribe's. `blood` is no tribe's: damage to your own minions (`redRake/`). The last four are
 *  the Core's (`looks/core.ts`). */
export const TRIBE_SETS = ['gold', 'demon', 'spirit', 'mech', 'neutral', 'beast', 'dragon', 'kobold', 'undead', 'celestial', 'blood', 'crimson', 'sapphire', 'silver', 'rose'] as const;
export const BLOOD_SET = TRIBE_SETS.indexOf('blood');
/** Everything the Boundless Core gives (R-FX-CORE-BORN-01). */
export const ROSE_SET = TRIBE_SETS.indexOf('rose');
export const setOf = (tribe: Tribe): number => Math.max(0, tribe === 'dwarf' ? 0 : TRIBE_SETS.indexOf(tribe));

/** Gains that belong to one buff arrive within this long of each other (ms) and share one play. Later ones are a new play over it. */
export const JOIN_MS = 60;
