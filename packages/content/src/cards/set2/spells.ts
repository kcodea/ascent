import type { CardDef } from '@game/core';

/**
 * Set 2's OWN tavern spells — the ones that only make sense with the Ruby engine (they mint or buff Rubies),
 * so they live in Set 2's pool and NOT in Set 1's. Set-agnostic spells stay in `set1/spells.ts` and carry over
 * via `SET1_SPELLS_IN_SET2` (see `sets.ts`); these are the Kobold/Ruby-specific additions on top.
 */
export const SET2_SPELLS: CardDef[] = [
  {
    // GREAT POT (owner design 2026-08-26) — the "one minion of each type" spread Fatecarver and Rune of the
    // Shared Table already use: ONE friendly minion per tribe, so a dual-tribe body fills BOTH its slots
    // rather than being counted twice, and an all-types body fills every remaining slot.
    id: 'greatpot',
    name: 'Great Pot',
    tribe: 'neutral',
    tier: 4,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 3,
    effects: [{ on: 'cast', do: 'buffOnePerTribe', params: { attack: 4, health: 4 } }],
    text: 'Give a minion of each type **+4/+4**.',
  },
  {
    // Ruby Shipment — cast: mint 2 RANDOM Rubies into your hand (owner Ruby batch 2026-09-24: cost 1 → 2, "Get 2
    // random Rubies." — each drawn separately from all six types, so the two can differ). Each is base + the run's
    // Ruby strength like every mint. Untargeted (self is ignored → no golden multiplier).
    id: 'rubyshipment',
    name: 'Ruby Shipment',
    tribe: 'kobold', // TRIBE-GATED (owner 2026-09-10): offered only when this tribe is a run tribe (`runSpells`)
    tier: 2,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'getRandomRubies', params: { count: 2 } }],
    text: 'Get **2 Special Rubies**.',
  },
  {
    // Facetwright ("Facetwright's Choice" until 2026-09-24; owner rename, id + art unchanged) — Choose One: your Rubies gain +1 Attack, or +1 Health (`rubyStatGain` → run
    // `rubyBonus`, which also grows Rubies already in hand). Untargeted; a flat +1 (no scaling), so the printed
    // value is always exact. Only already-cast Rubies don't grow (owner ruling 2026-07-23).
    id: 'facetwright',
    name: 'Facetwright',
    tribe: 'kobold', // TRIBE-GATED (owner 2026-09-10): offered only when this tribe is a run tribe (`runSpells`)
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    effects: [],
    chooseOne: [
      // Owner balance 2026-10-10: both options +1 -> +2.
      { text: 'Your Rubies gain **+2 Attack**.', effects: [{ on: 'cast', do: 'rubyStatGain', params: { attack: 2, health: 0 } }] },
      { text: 'Your Rubies gain **+2 Health**.', effects: [{ on: 'cast', do: 'rubyStatGain', params: { attack: 0, health: 2 } }] },
    ],
    text: '**Choose One:** your Rubies gain **+2 Attack**, or **+2 Health**.',
  },
  {
    // Give every tavern minion offer stats equal to your Rubies (base 1/1 + rubyBonus). Untargeted; the printed
    // +1/+1 greens to the live Ruby value via spellDisplayText.
    id: 'veinstorm',
    name: 'Veinstorm',
    tribe: 'kobold', // TRIBE-GATED (owner 2026-09-10): offered only when this tribe is a run tribe (`runSpells`)
    tier: 4,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    // Owner balance 2026-10-10: "Cast a Ruby on your minions and the shop." The Shop half is unchanged; `minions`
    // ALSO casts that same Ruby on every friendly minion first (the `spellPlayRubiesAll` landing, inside the one
    // factory so both halves share one value, spell power folded per the 2026-08-26 ruling).
    // Owner balance 2026-10-13 ("the veinstorm effect should only cast on shop, not friendly minions"): the
    // `minions` param is OFF again and the text is back to its pre-10-10 wording. The factory still honours
    // `minions: true` (and the combat split in `battlecryCastNamedSpell` reads it), so the minion half is a
    // one-param switch if it ever returns; nothing in the pool passes it today.
    effects: [{ on: 'cast', do: 'spellBuffShopByRuby' }],
    text: 'Your Shop minions **permanently** get stats equal to your Rubies (**+1/+1**), as **Rubies**.',
  },
  {
    // Ruby Transfer (owner add 2026-08-06) — consolidate a row's Rubies onto one body. `target: 'any'` so it
    // works on a SHOP offer too, where it steals from the shop neighbours instead (owner spec) — that is the
    // combo line: fatten a tavern minion off its neighbours, then buy it.
    id: 'rubytransfer',
    name: 'Ruby Transfer',
    tribe: 'kobold', // TRIBE-GATED (owner 2026-09-10): offered only when this tribe is a run tribe (`runSpells`)
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    target: 'any',
    effects: [{ on: 'cast', do: 'spellStealAdjacentRubies' }],
    text: "Cast **2 Rubies** on a minion. It **steals all Ruby buffs** from adjacent minions.",
  },
  // ── Ales (owner batch 2026-07-25; renamed from Work Orders 2026-07-26) ─────────────────────────────────────────────────────────────
  // A cycle of five cheap Tier-3 utility spells on one template: same tier, same cost, each paying a different
  // axis (economy / bodies / a spike / spread health / spread attack). SET 2 ONLY — they live in this file, so
  // they're in `SET2_SPELLS` and never reachable from a set-1 run.
  {
    id: 'wo_mine',
    name: 'Golden Ale',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'gainEmbers', params: { amount: 2 } }],
    text: 'Gain **2 Gold**.',
  },
  {
    // "Most common type" resolves through the shared `grantTopTypeMinion`, so it means the same thing here as
    // everywhere else: your dominant board tribe, capped at your tavern tier, drawn from the shared pool.
    id: 'wo_reinforcement',
    name: 'Reinforcing Ale',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'spellGrantTopTypeMinion' }],
    text: 'Get a minion of your **most common type**.',
  },
  {
    // Untargeted by design: you pick the recipient by ARRANGING your line, which also keeps the spell
    // deterministic (board order, no RNG).
    id: 'wo_champion',
    name: "Champion's Ale",
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'spellBuffLeftmost', params: { attack: 5, health: 5 } }],
    text: 'Give your **left-most** minion **+5/+5**.',
  },
  {
    id: 'wo_health',
    name: 'Defensive Ale',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'spellBuffRandomFriendlies', params: { count: 3, attack: 0, health: 3 } }],
    text: 'Give **3 random** friendly minions **+3 Health**.',
  },
  {
    id: 'wo_attack',
    name: 'Bloody Ale',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'spellBuffRandomFriendlies', params: { count: 3, attack: 3, health: 0 } }],
    text: 'Give **3 random** friendly minions **+3 Attack**.',
  },
  {
    // SET 2 ONLY (owner correction 2026-07-31): Ales are a set-2 currency, so this lives here rather than in
    // the shared set-1 toolkit.
    id: 'onthehouse',
    name: 'On the House',
    tribe: 'dwarf', // TRIBE-GATED (owner 2026-09-10): offered only when this tribe is a run tribe (`runSpells`)
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 4,
    effects: [{ on: 'cast', do: 'grantRandomAle', params: { count: 3 } }],
    text: 'Get **3 random Dwarven Ales**.',
  },

  {
    // The bait: point a Demon at the buffet. Four RANDOM shop consumes with the target as the eater, so every
    // consume payoff (Broodlord, Transfusion, Open Market, the eater's own on-consume) sees a real Demon eat.
    id: 'cupcakes',
    name: 'Cupcakes',
    tribe: 'neutral',
    tier: 4,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 4,
    target: 'friendly',
    targetTribe: 'demon',
    effects: [{ on: 'cast', do: 'spellTargetConsumesShop', params: { times: 4 } }],
    text: 'Target a **Demon**. It **Consumes 4** minions in the Shop.',
  },

  {
    // Owner add 2026-08-15. A plain, big targeted stat spell — the Spirit Fire line at a higher tier.
    id: 'sp_blessing',
    name: 'Blessing',
    tribe: 'neutral',
    tier: 4,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1, // owner spell batch 2026-10-10: 2 → 1 Gold
    target: 'any',
    effects: [
      { on: 'cast', do: 'spellBuffTarget', params: { attack: 3, health: 4 } },
      { on: 'cast', do: 'spellBuffTarget', params: { attack: 3, health: 4 } },
    ],
    text: 'Give a minion **+3/+4** twice.',
  },
  {
    // Owner add 2026-08-15. The die face IS the tier — a 2-Gold spell that can hand over a Tier-6 card, or a
    // Tier-1 one. Untargeted; the pull is seeded off the run cursor like every other random grant.
    id: 'sp_gamble',
    name: 'Gamble',
    tribe: 'neutral',
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1, // owner spell batch 2026-10-10: 2 → 1 Gold
    effects: [{ on: 'cast', do: 'spellGambleTierPull', params: {} }],
    text: 'Roll a die. Get a random minion or spell of that Tier.',
  },


  {
    // Owner add 2026-08-18. The Dragon payoff spell — buff a random friendly, then again for EVERY Dragon you
    // control (random each time, with replacement). Untargeted, so Flamebeat Drake and Warflame can cast it
    // mid-combat with no aim (`spellBuffRandomPerTribe` resolves in both phases).
    id: 'sp_dragonflame',
    name: 'Dragonflame',
    tribe: 'neutral',
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2, // owner spell batch 2026-10-10: 3 → 2 Gold
    effects: [{ on: 'cast', do: 'spellBuffRandomPerTribe', params: { tribe: 'dragon', base: 1, attack: 4, health: 4 } }],
    text: 'Give a friendly minion **+4/+4**. Repeat for every **Dragon** you control.',
  },
  {
    // Owner add 2026-08-18. A cheap Health pump that turns a Dragon into a Flurry threat. Targeted.
    id: 'sp_flutter',
    name: 'Flutter',
    tribe: 'neutral',
    tier: 4,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellBuffHealthGrantFlurryDragon', params: { health: 10 } }],
    text: 'Give a minion **+10 Health**. If it is a **Dragon**, also give it **Flurry**.',
  },
  {
    // Owner add 2026-09-23 (Balance 9/23): "Picnic - T5 1 cost - Give the right-most Shop minion +8/+8 permanently."
    // Untargeted. PERMANENT the way Market Tormentor is: the right-most Shop SLOT is enchanted for the run
    // (`rightmostSlotBuff`), re-landed on every fresh roll, and the buff rides the offer into the bought minion.
    // Spell power folds on both stats (the shop-buff family's rule; live text greens the number). No minion in
    // the Shop → the cast is refused (`spellFizzle.ts`). Set-agnostic: also opted into set 3 by id
    // (`SET3_SHARED_SPELL_IDS`), Dissipate's shape. No art yet: no master named Picnic exists (2026-09-23).
    id: 'sp_picnic',
    name: 'Picnic',
    tribe: 'neutral',
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    effects: [{ on: 'cast', do: 'spellBuffShopRightmost', params: { attack: 8, health: 8 } }],
    text: 'Give the right-most Shop minion **+8/+8** permanently.',
  },
];

/**
 * ── OUTSKIRTS 32, THE SHOP SPELLS (owner roster 2026-11-29) ─────────────────────────────────────────────────────────
 * Five new Set 2 Shop spells, in their own array so the manifest appends them last (and set 3, which opts Set 2 spells
 * in from `SET2_SPELLS` by id, never sees them). Spells are never Gilded.
 */
export const SET2_SPELLS_1129: CardDef[] = [
  {
    // POCKET CHANGE: one type per minion (a dual-type minion counts as either, an All-types minion as any one), the
    // Exhibition reading. The condition is on the board, so a cast that cannot pay is refused (`spellFizzle.ts`).
    id: 'sp_pocketchange',
    name: 'Pocket Change',
    tribe: 'neutral',
    tier: 1,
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
    effects: [{ on: 'cast', do: 'spellTuneUp', params: { less: 1 } }],
    text: 'Refresh your **Equipment** charge. Its next use costs **1** less.',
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
    // MIRROR IMAGE: a fresh copy of the target's card (none of its buffs, never Gilded), to hand.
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
    effects: [{ on: 'cast', do: 'spellCopyTargetPlain' }],
    text: 'Get a plain copy of a friendly minion.',
  },
];
