import type { CardDef } from '@game/core';

/**
 * CASCADES, THE NEUTRALS (owner roster 2026-11-29).
 * Five new neutrals, in their own array so the manifest appends them last and no earlier pool position moves.
 * Three carry the Quest keyword (`CardDef.quest`, engine in `sim/minionQuest.ts`), two the Equipment system.
 */
export const SET5_NEUTRALS: CardDef[] = [
  {
    // STOPWATCH: "Quest: Sell 6 minions. Reward: becomes ..." A "becomes" reward is an EVOLVE into a token form with
    // the same name (`n2_stopwatch_done`, below): stats, buffs and Gilded are kept, only the card changes. Its own
    // sale never counts (a Quest minion is not on the board when it is sold).
    id: 'n2_stopwatch',
    name: 'Stopwatch',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 2,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'sell', count: 6 }, reward: { kind: 'evolve', into: 'n2_stopwatch_done' } },
    text: '**Quest:** **Sell 6** minions. **Reward:** becomes: **Sell:** get a random minion of your **Shop Tier**.',
    goldenText: '**Quest:** **Sell 6** minions. **Reward:** becomes: **Sell:** get **2** random minions of your **Shop Tier**.',
  },
  {
    // Stopwatch's reward form. `currentTier`: EXACTLY the Shop Tier, read when it is sold. Gilded: 2 minions
    // (`battlecryGainRandomMinion` doubles its count, the Cheap Date convention).
    id: 'n2_stopwatch_done',
    name: 'Stopwatch',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 2,
    keywords: [],
    token: true,
    effects: [{ on: 'onSell', do: 'battlecryGainRandomMinion', params: { currentTier: true, count: 1 } }],
    text: '**Sell:** get a random minion of your **Shop Tier**.',
    goldenText: '**Sell:** get **2** random minions of your **Shop Tier**.',
  },
  {
    // TIME CAPSULE: counts one per Start of Turn it stands on your board. Gilded: two Discovers (the Quest rule).
    id: 'n2_timecapsule',
    name: 'Time Capsule',
    tribe: 'neutral',
    tier: 2,
    attack: 2,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'turns', count: 5 }, reward: { kind: 'discover', tier: 6 } },
    text: '**Quest:** stay on your board for **5 turns**. **Reward:** **Discover** a **Tier 6** minion.',
    goldenText: '**Quest:** stay on your board for **5 turns**. **Reward:** **Discover 2 Tier 6** minions.',
  },
  {
    // TRIPLE SEEKER: its type is rolled when the card SHOWS UP (a Shop offer, or the moment it reaches your hand any
    // other way) and printed on the card from then on: "minions of its type" reads "Beasts" (`syncMinionQuestTypes`,
    // `minionQuestText`). `noGild`: three copies never combine and every Gild effect skips it, so it has no Gilded
    // text. The reward is the game's one Triple Reward grant.
    id: 'n2_tripleseeker',
    name: 'Triple Seeker',
    tribe: 'neutral',
    tier: 3,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [],
    noTriple: true,
    noGild: true,
    quest: { goal: { kind: 'play', count: 6, ownType: true }, reward: { kind: 'tripleReward' } },
    text: "Has a random type every time it shows up. **Quest:** play **6** minions of its type. **Reward:** get a **Triple Reward**. (This card can't be Gilded.)",
  },
  {
    // MERCENARY: the Wayfinder Discover (`tribe: 'uncontrolled'`) on an Equipment. See `CONTRACT` in equipment.ts.
    id: 'n2_mercenary',
    name: 'Mercenary',
    tribe: 'neutral',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'contract' } }],
    text: '**Equip Contract (2): Discover** a minion of a type you do not control.',
    goldenText: '**Equip Contract (2): Discover** a minion of a type you do not control, twice.',
  },
  {
    // GRAND ARCHITECT: a board AURA (a `passive` marker, never dispatched). While it is on your board every Equipment
    // has one more own charge each turn and costs 1 less; `equipment.ts` reads it (`equipmentAuraOf`), the one place
    // the charge and cost rules live. Gilded doubles both numbers. Copies do not stack (the best one applies).
    id: 'n2_grandarchitect',
    name: 'Grand Architect',
    tribe: 'neutral',
    tier: 7,
    attack: 10,
    health: 10,
    keywords: [],
    effects: [{ on: 'passive', do: 'equipmentUsesAndDiscount', params: { uses: 1, less: 1 } }],
    text: 'Your **Equipment** can be used **twice** per turn and costs **(1)** less.',
    goldenText: 'Your **Equipment** can be used **3 times** per turn and costs **(2)** less.',
  },
];
