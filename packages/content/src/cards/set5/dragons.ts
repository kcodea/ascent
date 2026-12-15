import type { CardDef } from '@game/core';

/**
 * CASCADES, DRAGONS (owner batch 2026-11-29). Seven drawable Dragons and two evolved forms, in their own list
 * so the set manifest appends them at the very end of Cascades' `own` (declaration order drives seeded pool picks).
 *
 * Owner rule for this batch: no Dragon spell or Dragon effect here damages enemies. Every cast below is Lantern Light
 * (a buff), cast for real through each phase's cast pipeline, so a combat cast counts for "spells cast in combat"
 * (Flashover's own Quest, Queen Morro). Lantern Light is named and its hover shows the live value (the owner's
 * 2026-07-15 named-spell exception).
 */
export const SET5_DRAGONS: CardDef[] = [
  {
    // The self-sell trigger on the random-spell grant Scalefeather's Shout uses, pinned to Tier 1. Gilded: two.
    id: 'd2_scrollrunt',
    name: 'Scrollby',
    tribe: 'dragon',
    tier: 1,
    attack: 2,
    health: 2,
    keywords: [],
    effects: [{ on: 'onSell', do: 'battlecryGrantRandomSpell', params: { count: 1, tier: 1 } }],
    text: '**Sell:** get a random **Tier 1** spell.',
    goldenText: '**Sell:** get **2** random **Tier 1** spells.',
  },
  {
    // Echo: a real Lantern Light cast on a random OTHER friendly Dragon (one seeded pick). No Dragon, no cast. Gilded
    // casts it twice on that Dragon.
    id: 'd2_spark',
    name: 'Spark',
    tribe: 'dragon',
    tier: 1,
    attack: 2,
    health: 1,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleCastNamedSpellOnRandomTribe', params: { spellId: 'lanternlight', tribe: 'dragon' } }],
    text: '**Echo:** cast **Lantern Light** on a random friendly Dragon.',
    goldenText: '**Echo:** cast **Lantern Light** twice on a random friendly Dragon.',
  },
  {
    // Rally: a real Growth cast, every swing (owner balance 2026-12-11; it was Lantern Light on itself). Flamebeat's
    // factory: the named spell goes through each phase's cast pipeline. Gilded casts it twice.
    id: 'd2_sparkscale',
    name: 'Sparkscale',
    tribe: 'dragon',
    tier: 2,
    attack: 1, // owner balance 2026-12-15: 2/3 to 1/2
    health: 2,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyCastNamedSpell', params: { spellId: 'growth' } }],
    text: '**Rally:** cast **Growth**.',
    goldenText: '**Rally:** cast **Growth** twice.',
  },
  {
    // QUEST (shout): every Shout fire on your side counts, in the Shop, at End of Turn and in combat. Its own play is
    // never counted (the Quest rule). 4 Shouts since 2026-12-11 (was 3).
    id: 'd2_towncrier',
    name: 'Earphones',
    tribe: 'dragon',
    tier: 2,
    attack: 2,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'shout', count: 4 }, reward: { kind: 'evolve', into: 'd2_herald' } },
    text: '**Quest:** trigger **4 Shouts**. **Reward:** **Evolve** into **Earwing**.',
    goldenText: '**Quest:** trigger **4 Shouts**. **Reward:** **Evolve** into **Earwing**.',
  },
  {
    // TOWN CRIER'S EVOLVED FORM. The named-minion grant Warpath's Shout uses, on the End of Turn trigger.
    id: 'd2_herald',
    name: 'Earwing',
    tribe: 'dragon',
    tier: 2,
    attack: 2,
    health: 4,
    keywords: [],
    token: true, // reached only through Earphones's Quest
    effects: [{ on: 'endOfTurn', do: 'battlecryGrantMinion', params: { cardId: 'd2_broodwhelp', count: 1 } }],
    text: '**End of Turn:** get a **Brood Whelp**.',
    goldenText: '**End of Turn:** get **2 Brood Whelps**.',
  },
  {
    // EQUIP TEXTBOOK (owner balance 2026-12-11; it was "Hoard": a Shop spell of exactly your Shop Tier): a Discover of
    // Shop spells at or below your Shop tier. The Equipment keeps its id (`hoard`). Gilded: two Discovers.
    id: 'd2_hoardkeeper',
    name: 'Keeper Crumb',
    tribe: 'dragon',
    tier: 4, // owner balance 2026-12-15: Tier 5 5/6 to Tier 4 5/5
    attack: 5,
    health: 5,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'hoard' } }],
    text: '**Equip Textbook (1): Discover** a Shop spell.',
    goldenText: '**Equip Textbook (1): Discover** a Shop spell, twice.',
  },
  {
    // QUEST (Shop spells cast in combat by your side; the text says "Shop spells" since owner 2026-12-15, the count was
    // always the Shop-spell counter, never Rubies). The "becomes" reward is an evolve into a form with the same name.
    id: 'd2_flashover',
    name: 'Suulo',
    tribe: 'dragon',
    tier: 6,
    attack: 7,
    health: 7,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'spellCombat', count: 12 }, reward: { kind: 'evolve', into: 'd2_flashover_lit' } },
    text: '**Quest:** cast **12 Shop spells** in combat. **Reward:** **Evolve** into **Flashover**.',
    goldenText: '**Quest:** cast **12 Shop spells** in combat. **Reward:** **Evolve** into **Flashover**.',
  },
  {
    // FLASHOVER'S BECOMES-FORM (same name). `tribeHealthGainAlsoAttack` is a passive marker read at the one place each
    // phase's stat gains land (`ctx.buff` in combat, `addBuff` in the Shop): a board Dragon that gains Health gains
    // that much Attack per Flashover you control (a Gilded one counts twice). The Attack it gives never triggers
    // another Flashover.
    id: 'd2_flashover_lit',
    name: 'Flashover',
    tribe: 'dragon',
    tier: 6,
    attack: 7,
    health: 7,
    keywords: [],
    token: true, // reached only through Flashover's Quest
    effects: [{ on: 'passive', do: 'tribeHealthGainAlsoAttack', params: { tribe: 'dragon' } }],
    text: 'When a friendly Dragon gains Health, it gains that much Attack.',
    goldenText: 'When a friendly Dragon gains Health, it gains **double** that much Attack.',
  },
  {
    // Two halves. The gain is Ember Whelp's Shout watcher (`battlecryTriggered`: every Shout fire, both phases) with
    // an improving size; the improve is a cards-played meter (`cardsPlayed`, every 4, per copy, carried across turns).
    // The size it gives right now is printed (`shoutGainImprovingText`).
    id: 'd2_sunscale',
    name: 'Sunscale',
    tribe: 'dragon',
    tier: 6,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [
      { on: 'battlecryTriggered', do: 'onBattlecryBuffSelfImproving', params: { attack: 2, health: 2 } },
      { on: 'cardsPlayed', do: 'cardsPlayedImproveSelf', params: { every: 4, attack: 2, health: 2 } },
    ],
    text: 'After you trigger a **Shout**, this gains **+2/+2**. When you play **4 cards**, improve this by **+2/+2**.',
    goldenText: 'After you trigger a **Shout**, this gains **+4/+4**. When you play **4 cards**, improve this by **+4/+4**.',
  },
];
