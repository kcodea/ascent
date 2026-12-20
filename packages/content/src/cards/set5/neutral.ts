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
    name: 'Pocket Watch',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 2,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'sell', count: 4 }, reward: { kind: 'evolve', into: 'n2_stopwatch_done' } }, // owner balance 2026-12-15 (was 6)
    text: 'When you **Sell 4** minions, **Evolve** into **Stopwatch**.',
    goldenText: 'When you **Sell 4** minions, **Evolve** into **Stopwatch**.',
  },
  {
    // Stopwatch's reward form. OWNER BALANCE 2026-12-11: "Start of Turn: Get a random minion of your most common type"
    // (it was "Sell: get a random minion of your Shop Tier"). The type is read when it fires; the minion is at or below
    // your Shop tier, like every random get. Gilded: 2 minions (`battlecryGainRandomMinion` doubles its count).
    id: 'n2_stopwatch_done',
    name: 'Stopwatch',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 2,
    keywords: [],
    token: true,
    effects: [{ on: 'endOfTurn', do: 'battlecryGainRandomMinion', params: { tribe: 'mostCommon', count: 1 } }],
    text: '**End of Turn:** get a random minion of your most common type.',
    goldenText: '**End of Turn:** get **2** random minions of your most common type.',
  },
  {
    // TIME CAPSULE: counts one per Start of Turn it stands on your board, unless it died in the combat before. Gilded: two Discovers (the Quest rule).
    // OWNER BALANCE 2026-12-15: "quest: survive a turn. reward: discover a minion from the tier above you" (it was 5
    // turns for a Tier 6 minion). The tier is your Shop tier + 1 when it pays, capped at the run's top tier.
    id: 'n2_timecapsule',
    name: 'Time Capsule',
    tribe: 'neutral',
    tier: 2,
    attack: 2,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'turns', count: 2 }, reward: { kind: 'discover', aboveShopTier: 1 } }, // owner 2026-12-19: 2 turns (was 1)
    text: '**Quest:** survive **2** turns. **Reward:** **Discover** a minion from the tier above you.',
    goldenText: '**Quest:** survive **2** turns. **Reward:** **Discover 2** minions from the tier above you.',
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
    quest: { goal: { kind: 'play', count: 5, ownType: true }, reward: { kind: 'tripleReward' } }, // owner balance 2026-12-15 (was 6)
    text: "**Quest:** play **5** minions of its type. **Reward:** get a **Triple Reward**. (This card can't be Gilded.)",
  },
  {
    // MERCENARY: the Wayfinder Discover (`tribe: 'uncontrolled'`) on an Equipment. See `CONTRACT` in equipment.ts.
    id: 'n2_mercenary',
    name: 'Mercenary',
    tribe: 'neutral',
    tier: 3, // owner balance 2026-12-15 (was 4)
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
  {
    // WHITE BELT WALTER (owner 2026-12-15): "create new neutral T5 minion: White Belt Walter -> Quest: Play 5 minions.
    // Reward: Discover a Spell and Minion." Any minion played counts. The Reward is two Discovers, the spell first
    // (`withSpell`), the minion from your Shop tier. Gilded doubles both. 7/7 (owner 2026-12-15: "make walter a 7/7"). Appended last: pool order seeds the Shop.
    id: 'n2_whitebeltwalter',
    name: 'White Belt Walter',
    tribe: 'neutral',
    tier: 6, // owner balance 2026-12-15 (was Tier 5)
    attack: 7,
    health: 7,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'play', count: 5 }, reward: { kind: 'discover', withSpell: true } },
    text: '**Quest:** play **5** minions. **Reward:** **Discover** a spell and a minion.',
    goldenText: '**Quest:** play **5** minions. **Reward:** **Discover 2** spells and **2** minions.',
  },
  {
    // GILLIGAN (owner 2026-12-15): "Gilligan T6 10/9 - Quest: Activate Equipment. Reward: Give your minions +5/+5 and
    // improve this. This means every future Gilligan (or a reset Gilligan) will improve by 5/5 each time, so it'd be
    // 10/10 for the second, and so on." One activation completes it. The tally is the run's (`questBuffImprove`), so
    // another copy and a copy reset by Again! both pay the improved grant. The text prints the current grant
    // (`questBuffImproveText`). Gilded doubles the grant and improves twice.
    id: 'n2_gilligan',
    name: 'Gilligan',
    tribe: 'neutral',
    tier: 6,
    attack: 10,
    health: 9,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'equipment', count: 1 }, reward: { kind: 'card', cardId: 'sp_tuneup' } }, // owner balance 2026-12-15 (was: give your minions +5/+5 and improve this)
    text: '**Quest:** activate an **Equipment**. **Reward:** get a **Tune-Up**.',
    goldenText: '**Quest:** activate an **Equipment**. **Reward:** get **2 Tune-Ups**.',
  },
];
