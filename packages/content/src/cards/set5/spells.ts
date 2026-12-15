import type { CardDef } from '@game/core';

/**
 * CASCADES, THE SHOP SPELLS (owner roster 2026-11-29).
 * Five new Shop spells, in their own array so the manifest appends them last (and set 3, which opts Set 2 spells
 * in from `SET2_SPELLS` by id, never sees them). Spells are never Gilded.
 */
export const SET5_SPELLS: CardDef[] = [
  {
    // POCKET CHANGE: one type per minion (a dual-type minion counts as either, an All-types minion as any one), the
    // Exhibition reading. The condition is on the board, so a cast that cannot pay is refused (`spellFizzle.ts`).
    id: 'sp_pocketchange',
    name: 'Pocket Change',
    tribe: 'neutral',
    tier: 4, // owner balance 2026-12-10 (was Tier 1)
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    effects: [{ on: 'cast', do: 'spellGainGoldIfTypes', params: { types: 3, amount: 3 } }],
    text: 'If you control minions of **3** different types, gain **3 Gold**.',
  },
  {
    // LAST ORDERS: one random Dwarven Ale, then a charge: the next Ale cast from hand this turn casts one more time.
    id: 'sp_lastorders',
    name: 'Last Orders',
    tribe: 'dwarf', // TRIBE-GATED: offered only when Dwarf is a run tribe (`runSpells`)
    tier: 2,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    effects: [
      { on: 'cast', do: 'grantRandomAle', params: { count: 1 } },
      { on: 'cast', do: 'armNextAleExtraCast' },
    ],
    text: 'Get a **Dwarven Ale**. Your next Ale this turn casts **twice**.',
  },
  {
    // TUNE-UP: lands on the Equipment your slot shows. `needsEquipment`: only offered while you have an Equipment in
    // play, and a cast with none held is refused.
    id: 'sp_tuneup',
    name: 'Tune-Up',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    needsEquipment: true,
    // Owner balance 2026-12-11: the refresh only (it also made the next use cost 1 less).
    effects: [{ on: 'cast', do: 'spellTuneUp', params: { less: 0 } }],
    text: "Refresh your current **Equipment**'s charge.",
  },
  {
    // DIG SITE: data only. A minion Discover up to your Shop Tier, narrowed to minions that grant Equipment.
    id: 'sp_digsite',
    name: 'Dig Site',
    tribe: 'neutral',
    tier: 4,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 3,
    effects: [],
    discoverOnPlay: { filter: 'equip' },
    text: '**Discover** an **Equip** minion.',
  },
  {
    // MIRROR IMAGE: a fresh copy of the target's card (none of its buffs, never Gilded), to hand. `singleCast` (owner
    // balance 2026-12-10): no cast multiplier ever repeats it (Yazzus, a Grimoire, Queen Morro, a next-spell charge).
    id: 'sp_mirrorimage',
    name: 'Mirror Image',
    tribe: 'neutral',
    tier: 6,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 5,
    target: 'friendly',
    singleCast: true,
    effects: [{ on: 'cast', do: 'spellCopyTargetPlain' }],
    text: 'Get a plain copy of a friendly minion. **(Cannot multi-cast)**',
  },
  {
    // AGAIN! (owner 2026-12-15): "create a new t3 spell: Again! - 1 cost, reset a Quest minion that has granted a
    // reward". The Quest counts from 0 again and can pay again; stats do not change; a Gilded Quest minion is a legal
    // target. It can be cast on ANY friendly minion so it can always be spent: on a minion with no Quest the cast is
    // used (spell watchers fire) and nothing Quest-related happens. `targetNotOpenQuest` refuses only a Quest minion
    // whose Quest is still in progress (the spell stays in hand). Appended last: pool order
    // seeds the Shop.
    id: 'sp_again',
    name: 'Again!',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    target: 'friendly',
    targetNotOpenQuest: true,
    effects: [{ on: 'cast', do: 'spellResetQuest' }],
    text: 'Reset a **Quest** minion that has granted its **Reward**. It can complete its **Quest** again.',
  },
];
