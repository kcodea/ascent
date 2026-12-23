import type { CardDef } from '@game/core';

/**
 * CASCADES, DEMONS (owner batch 2026-11-29). Nine drawable Demons and one evolved form, in their own list so the
 * set manifest appends them at the very end of Cascades' `own` (declaration order drives seeded pool picks).
 *
 *  - Quest minions (`quest`, the minion keyword): Small Print, Moshmellows, Sparky.
 *  - Equip minions (Equipment in `equipment.ts`): Fine Dining (Napkin), Soul Broker (Summons), Jargus (Soul Jar).
 *  - Feast Master, Backdraft and Tyrant are triggers on existing events (`onConsume`, `onDamaged`).
 */
export const SET5_DEMONS: CardDef[] = [
  {
    // QUEST (consume): every Shop minion or Fodder your side Consumes while this stands on the board counts. The
    // reward is a Discover of Tier 3 and Tier 4 Demons, whatever your Shop tier (owner balance 2026-12-11; was exactly
    // Tier 4). Gilded: two Discovers (the Quest rule).
    id: 'dm_smallprint',
    name: 'Small Print',
    tribe: 'demon',
    tier: 2, // owner balance 2026-12-15 (was Tier 1, Consume 4)
    attack: 2, // owner planner 2026-12-23 (was 1)
    health: 5, // owner planner 2026-12-23 (was 2)
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'consume', count: 3 }, reward: { kind: 'discover', tier: 4, minTier: 3, tribe: 'demon' } },
    text: '**Quest:** **Consume 3** minions. **Reward:** **Discover** a **Demon** from **Tier 3 or 4**.',
    goldenText: '**Quest:** **Consume 3** minions. **Reward:** **Discover 2 Demons** from **Tier 3 or 4**.',
  },
  {
    // EQUIP, aimed at a friendly DEMON, who Consumes one random Shop minion (owner balance 2026-12-11; it was: aim at a
    // Shop minion, a random friendly Demon eats it). Gilded: the eater gains double the meal's stats.
    id: 'dm_finedining',
    name: 'Fine Dining',
    tribe: 'demon',
    tier: 1, // owner balance 2026-12-15 (was Tier 2); 2026-12-11 (was Tier 3, 3/4)
    attack: 3, // owner planner 2026-12-23 (was 2)
    health: 2, // owner planner 2026-12-23 (was 1)
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'napkin' } }],
    text: '**Equip Napkin (1):** a friendly **Demon Consumes** a random minion in the Shop.',
    goldenText: '**Equip Napkin (1):** a friendly **Demon Consumes** a random minion in the Shop and gains **double** its stats.',
  },
  {
    // EQUIP: a random Demon from the run's buyable pool, at or below the Shop tier (Grobbus's rule). Gilded: two.
    id: 'dm_soulbroker',
    name: 'Soul Broker',
    tribe: 'demon',
    tier: 3, // owner planner 2026-12-23 (was 4)
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'summons' } }],
    text: '**Equip Summons (1):** get a random **Demon**.',
    goldenText: '**Equip Summons (1):** get **2** random **Demons**.',
  },
  {
    // QUEST (play, Demons): the reward is the permanent Shop buff ("give minions in the Shop"). Gilded: +14/+10.
    id: 'dm_moshmellows',
    name: 'Moshmellows',
    tribe: 'demon',
    tier: 3, // owner balance 2026-12-15 (was Tier 4); 2026-12-11 (was Tier 5, 6/5)
    attack: 5,
    health: 5,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'play', count: 5, tribe: 'demon' }, reward: { kind: 'shopBuff', attack: 7, health: 5 } },
    text: '**Quest:** play **5 Demons**. **Reward:** give minions in the Shop **+7/+5**.',
    goldenText: '**Quest:** play **5 Demons**. **Reward:** give minions in the Shop **+14/+10**.',
  },
  {
    // EQUIP, aimed at a friendly DEMON (`targetTribe`), who eats every minion standing in the Shop at that moment.
    // Gilded: it gains double their stats.
    id: 'dm_pitwarden',
    name: 'Jargus',
    tribe: 'demon',
    tier: 4, // owner planner 2026-12-23 (was 5)
    attack: 5,
    health: 6,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'soul_jar' } }],
    text: '**Equip Soul Jar (4):** a friendly **Demon Consumes** every minion in the Shop.',
    goldenText: '**Equip Soul Jar (4):** a friendly **Demon Consumes** every minion in the Shop and gains **double** their stats.',
  },
  {
    // QUEST (damage dealt by THIS body, in combat): 250 since 2026-12-11 (was 60). The evolve happens mid-fight and carries home.
    id: 'dm_sparky',
    name: 'Sparky',
    tribe: 'demon',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [],
    // Owner balance 2026-12-15: "sparky quest -> play 10 demons" (was: this deals 250 damage).
    quest: { goal: { kind: 'play', count: 10, tribe: 'demon' }, reward: { kind: 'evolve', into: 'dm_pitlord' } },
    text: 'When you play **10 Demons**, **Evolve** into **Pit Lord**.',
    goldenText: 'When you play **10 Demons**, **Evolve** into **Pit Lord**.',
  },
  {
    // SPARKY'S EVOLVED FORM: just Ricochet (owner 2026-11-30: "remove the deals 4 dmg to all enemies thing from pit
    // lord, so he's just Ricochet"). The `afterAttackDamageAllEnemies` primitive stays in the engine, unused.
    id: 'dm_pitlord',
    name: 'Pit Lord',
    tribe: 'demon',
    tier: 5,
    attack: 5,
    health: 7, // was 6 (owner planner 2026-12-23)
    keywords: ['RC'], // Ricochet instead of Cleave (owner 2026-11-30, R-RICOCHET-01)
    token: true, // reached only through Sparky's Quest
    effects: [],
    text: '**Ricochet.**',
    goldenText: '**Ricochet.**',
  },
  {
    // Every Consume by a friendly Demon (a Shop minion or Fodder) pays every OTHER minion on your board. A Consume is
    // a Shop action, so the gain is permanent.
    id: 'dm_feastmaster',
    name: 'Feast Master',
    tribe: 'demon',
    tier: 6,
    attack: 6,
    health: 7,
    keywords: [],
    effects: [{ on: 'onConsume', do: 'onConsumeBuffOthers', params: { tribe: 'demon', attack: 3, health: 3 } }], // owner balance 2026-12-10 (was +4/+6)
    text: 'After a friendly Demon **Consumes**, give your other minions **+3/+3**.',
    goldenText: 'After a friendly Demon **Consumes**, give your other minions **+6/+6**.',
  },
  {
    // OWNER REWORK 2026-12-10 (was a Tier 6 5/8: "When a friendly minion takes damage, give it +4/+4 permanently"; the
    // `onFriendlyDamagedBuffVictim` primitive stays in the engine, unused). Now a Tier 3 3/4 death watcher: each time
    // ANOTHER friendly Demon dies in combat, it deals 3 damage to a random enemy minion. Gilded: 2 different enemies.
    // Combat only: the Shop has no enemies.
    id: 'dm_backdraft',
    name: 'Backdraft',
    tribe: 'demon',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'onTribeDeathDamageRandomEnemy', params: { tribe: 'demon', amount: 3, targets: 1 } }],
    text: 'When a friendly **Demon** dies, deal **3** damage to a random enemy.',
    goldenText: 'When a friendly **Demon** dies, deal **3** damage to **2** random enemies.',
  },
  {
    // A friendly Demon that takes a landed hit throws 3 damage at 3 random enemy minions. The damaged Demon is the
    // dealer, so it is Demon damage (Leech, Axeman, Rad Rachel and Pummel all hear it). Damage dealt by this effect
    // never triggers a Tyrant, on either side.
    id: 'dm_hellfiretyrant',
    name: 'Tyrant',
    tribe: 'demon',
    tier: 7,
    attack: 9,
    health: 12,
    keywords: [],
    effects: [{ on: 'onDamaged', do: 'onTribeDamagedRetaliate', params: { tribe: 'demon', amount: 3, targets: 3 } }],
    text: 'After a friendly Demon takes damage, it deals **3** damage to **3** enemy minions.',
    goldenText: 'After a friendly Demon takes damage, it deals **6** damage to **3** enemy minions.',
  },
];
