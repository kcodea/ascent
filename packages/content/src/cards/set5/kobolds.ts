import type { CardDef } from '@game/core';

/**
 * CASCADES, 2026-11-29 (owner roster): six Kobolds (Gem Bastion became Little Batty's reward form on 2026-12-11). A list of its own, APPENDED at the very end of Cascades'
 * `own`, so no position moves. Shop halves that are not a plain factory live in `sim/cascadesDwarvesKobolds.ts`.
 */
export const SET5_KOBOLDS: CardDef[] = [
  {
    // ROOKIE MINER: 10 Rubies landing in your hand while it stands on your board (Rubies won in a fight count when they
    // arrive), then Discover a Tier 3 Kobold (exactly Tier 3). Gilded: two Discovers.
    id: 'k_rookieminer',
    name: 'Rookie',
    tribe: 'kobold',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [],
    // Owner balance 2026-12-15: "rookie - quest objective down to 6 rubies" (was 10).
    quest: { goal: { kind: 'rubies', count: 6 }, reward: { kind: 'discover', tier: 3, tribe: 'kobold' } },
    text: '**Quest:** get **6 Rubies**. **Reward:** **Discover** a **Tier 3 Kobold**.',
    goldenText: '**Quest:** get **6 Rubies**. **Reward:** **Discover 2 Tier 3 Kobolds**.',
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
    health: 1, // owner planner 2026-12-23 (was 3)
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
    // strength kept). Gilded: the same, then one more Special Ruby (doubling a "become" makes no sense),
    // it costs 1 Gold, not 2 (`gildedCost`), and it has 2 charges each turn (`gildedCharges`; both owner 2026-12-17).
    id: 'k_lapidary',
    name: 'Lapidary',
    tribe: 'kobold',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'loupe' } }],
    text: '**Equip Loupe (2):** the **Rubies** in your hand become **Special Rubies**.',
    goldenText: '**Equip Loupe (1):** the **Rubies** in your hand become **Special Rubies**. Get a **Special Ruby**. Can be used **twice** per turn.',
  },
  {
    // LITTLE BATTY (owner balance 2026-12-11): the Tier 5 4/9 that takes Gem Bastion's place in the Shop. Quest: 12
    // Rubies CAST on this body, from any source (a hand cast, a card, a rune, an Equipment; each Ruby of a multi-cast
    // counts; a bounce hop is not a cast), in the Shop and in a fight. Reward: it evolves into Bastion on the spot,
    // keeping its body. The Quest is the same for a Gilded copy.
    id: 'k_littlebatty',
    name: 'Little Batty',
    tribe: 'kobold',
    tier: 5,
    attack: 4,
    health: 9,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'rubyOnSelf', count: 12 }, reward: { kind: 'evolve', into: 'k_gembastion' } },
    text: 'When you cast **12 Rubies** on this, **Evolve** into **Bastion**.',
    goldenText: 'When you cast **12 Rubies** on this, **Evolve** into **Bastion**.',
  },
  {
    // BASTION (renamed from Gem Bastion 2026-12-11; the id stays): Little Batty's evolved form, reached only through its
    // Quest (`token`). "Taunt. When a Ruby is cast on this, give it Ward.": a Ruby CAST on it while it has no Ward
    // gives it one, in the Shop and mid-fight (one arena body). It is not printed with Ward any more. A keyword does
    // not double: Gilded is the same.
    id: 'k_gembastion',
    name: 'Bastion',
    tribe: 'kobold',
    tier: 5,
    attack: 4,
    health: 9,
    keywords: ['T'],
    token: true,
    effects: [{ on: 'onRubyPlayed', do: 'rubyPlayedRegainWard' }],
    text: '**Taunt.** When a **Ruby** is cast on this, give it **Ward**.',
    goldenText: '**Taunt.** When a **Ruby** is cast on this, give it **Ward**.',
  },
  {
    // HOT HANDS: counts every CAST of a Ruby from your hand while it stands on your board (its own meter, `rubyCastTick`,
    // drawn as the N/4 counter): a Ruby that casts 3 times counts 3 (R-HOT-HANDS-01). Every 4th also lands on each of your board Kobolds: a real Ruby landing each. A passive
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
