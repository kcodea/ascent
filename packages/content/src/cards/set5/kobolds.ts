import type { CardDef } from '@game/core';

/**
 * CASCADES, 2026-11-29 (owner roster): six Kobolds. A list of its own, APPENDED at the very end of Cascades'
 * `own`, so no position moves. Shop halves that are not a plain factory live in `sim/cascadesDwarvesKobolds.ts`.
 */
export const SET5_KOBOLDS: CardDef[] = [
  {
    // ROOKIE MINER: 10 Rubies landing in your hand while it stands on your board (Rubies won in a fight count when they
    // arrive), then Discover a Tier 3 Kobold (exactly Tier 3). Gilded: two Discovers.
    id: 'k_rookieminer',
    name: 'Rookie Miner',
    tribe: 'kobold',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'rubies', count: 10 }, reward: { kind: 'discover', tier: 3, tribe: 'kobold' } },
    text: '**Quest:** get **10 Rubies**. **Reward:** **Discover** a **Tier 3 Kobold**.',
    goldenText: '**Quest:** get **10 Rubies**. **Reward:** **Discover 2 Tier 3 Kobolds**.',
  },
  {
    // GEM GAMBLER: the Gamble spell's die (one seeded d6 on the run cursor and the same `gambleRoll` stamp, so the same
    // tumbling die and the same held-back prize). Gilded: one die, twice the Rubies. A Shout re-fired in a fight rolls
    // on the combat rng and the Rubies ride the combat hand channel.
    id: 'k_gemgambler',
    name: 'Gem Gambler',
    tribe: 'kobold',
    tier: 2,
    attack: 2,
    health: 3,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryRollRubies', params: { sides: 6 } }],
    text: '**Shout:** roll a die. Get that many **Rubies**.',
    goldenText: '**Shout:** roll a die. Get **twice** that many **Rubies**.',
  },
  {
    // JEWELER: a different card from the Choose One Kobold "Jewel" (`k3_jeweler`), so this id is `k_jewelsmith`.
    // Equip Chisel (2 Gold): 4 plain Rubies. Gilded: 8.
    id: 'k_jewelsmith',
    name: 'Jeweler',
    tribe: 'kobold',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'chisel' } }],
    text: '**Equip Chisel (2):** get **4 Rubies**.',
    goldenText: '**Equip Chisel (2):** get **8 Rubies**.',
  },
  {
    // LAPIDARY: Equip Loupe (2 Gold): every PLAIN Ruby in your hand becomes a Special Ruby (each drawn separately, its
    // strength kept). Gilded: the same, then one more Special Ruby (doubling a "become" makes no sense).
    id: 'k_lapidary',
    name: 'Lapidary',
    tribe: 'kobold',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'loupe' } }],
    text: '**Equip Loupe (2):** the **Rubies** in your hand become **Special Rubies**.',
    goldenText: '**Equip Loupe (2):** the **Rubies** in your hand become **Special Rubies**. Get a **Special Ruby**.',
  },
  {
    // GEM BASTION: a Ruby CAST on it while it has no Ward gives the Ward back, in the Shop and mid-fight (one arena
    // body). It is printed with Ward, so "has no Ward" is "lost it". A keyword does not double: Gilded is the same.
    id: 'k_gembastion',
    name: 'Gem Bastion',
    tribe: 'kobold',
    tier: 5,
    attack: 4,
    health: 9,
    keywords: ['T', 'DS'],
    effects: [{ on: 'onRubyPlayed', do: 'rubyPlayedRegainWard' }],
    text: '**Taunt. Ward.** When this loses **Ward**, it gains **Ward** again the next time a **Ruby** is cast on it.',
    goldenText: '**Taunt. Ward.** When this loses **Ward**, it gains **Ward** again the next time a **Ruby** is cast on it.',
  },
  {
    // HOT HANDS: counts the Ruby CARDS you cast from hand while it stands on your board (its own meter, `rubyCastTick`,
    // drawn as the N/4 counter). Every 4th also lands on each of your board Kobolds: a real Ruby landing each. A passive
    // MARKER: the hand-Ruby chokepoint reads it (`handRubyCastCascades`). Gilded: twice on each.
    id: 'k_hothands',
    name: 'Hot Hands',
    tribe: 'kobold',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [{ on: 'passive', do: 'handRubyCastAllTribe', params: { every: 4, tribe: 'kobold' } }],
    text: 'Every **4th Ruby** you cast from your hand is cast on all your **Kobolds**.',
    goldenText: 'Every **4th Ruby** you cast from your hand is cast **twice** on all your **Kobolds**.',
  },
];
