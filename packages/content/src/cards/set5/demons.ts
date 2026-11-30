import type { CardDef } from '@game/core';

/**
 * CASCADES, DEMONS (owner batch 2026-11-29). Nine drawable Demons and one evolved form, in their own list so the
 * set manifest appends them at the very end of Cascades' `own` (declaration order drives seeded pool picks).
 *
 *  - Quest minions (`quest`, the minion keyword): Small Print, Moshmellows, Sparky.
 *  - Equip minions (Equipment in `equipment.ts`): Fine Dining (Napkin), Soul Broker (Summons), Pit Warden (Soul Jar).
 *  - Feast Master, Backdraft and Hellfire Tyrant are triggers on existing events (`onConsume`, `onDamaged`).
 */
export const SET5_DEMONS: CardDef[] = [
  {
    // QUEST (consume): every Shop minion or Fodder your side Consumes while this stands on the board counts. The
    // reward is a minion Discover pinned to Tier 4 Demons. Gilded: two Discovers (the Quest rule).
    id: 'dm_smallprint',
    name: 'Small Print',
    tribe: 'demon',
    tier: 1,
    attack: 1,
    health: 2,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'consume', count: 4 }, reward: { kind: 'discover', tier: 4, tribe: 'demon' } },
    text: '**Quest:** **Consume 4** minions. **Reward:** **Discover** a **Tier 4 Demon**.',
    goldenText: '**Quest:** **Consume 4** minions. **Reward:** **Discover 2 Tier 4 Demons**.',
  },
  {
    // EQUIP, aimed at a SHOP minion (`targetMode: 'shop'`, the first Equipment to aim there). The eater is a random
    // friendly Demon. Gilded: the eater gains double the meal's stats (the tribe's Gilded rider).
    id: 'dm_finedining',
    name: 'Fine Dining',
    tribe: 'demon',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'napkin' } }],
    text: '**Equip Napkin (1):** choose a minion in the Shop. A random friendly **Demon Consumes** it.',
    goldenText: '**Equip Napkin (1):** choose a minion in the Shop. A random friendly **Demon Consumes** it and gains **double** its stats.',
  },
  {
    // EQUIP: a random Demon from the run's buyable pool, at or below the Shop tier (Grobbus's rule). Gilded: two.
    id: 'dm_soulbroker',
    name: 'Soul Broker',
    tribe: 'demon',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'summons' } }],
    text: '**Equip Summons (2):** get a random **Demon**.',
    goldenText: '**Equip Summons (2):** get **2** random **Demons**.',
  },
  {
    // QUEST (play, Demons): the reward is the permanent Shop buff ("give minions in the Shop"). Gilded: +14/+10.
    id: 'dm_moshmellows',
    name: 'Moshmellows',
    tribe: 'demon',
    tier: 5,
    attack: 6,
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
    name: 'Pit Warden',
    tribe: 'demon',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'soul_jar' } }],
    text: '**Equip Soul Jar (3):** a friendly **Demon Consumes** every minion in the Shop.',
    goldenText: '**Equip Soul Jar (3):** a friendly **Demon Consumes** every minion in the Shop and gains **double** their stats.',
  },
  {
    // QUEST (damage dealt by THIS body, in combat). The evolve happens mid-fight and carries home.
    id: 'dm_sparky',
    name: 'Sparky',
    tribe: 'demon',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'damageDealt', count: 60 }, reward: { kind: 'evolve', into: 'dm_pitlord' } },
    text: '**Quest:** this deals **60** damage. **Reward:** evolve into **Pit Lord**: **Ricochet.** After this attacks, deal **4** damage to all enemies.',
    goldenText: '**Quest:** this deals **60** damage. **Reward:** evolve into **Pit Lord**: **Ricochet.** After this attacks, deal **8** damage to all enemies.',
  },
  {
    // SPARKY'S EVOLVED FORM. `afterAttackDamageAllEnemies` is a passive marker the simulator reads when one of this
    // body's swings has fully resolved: the volley is dealt BY this body, so it is Demon damage.
    id: 'dm_pitlord',
    name: 'Pit Lord',
    tribe: 'demon',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: ['RC'], // Ricochet instead of Cleave (owner 2026-11-30, R-RICOCHET-01)
    token: true, // reached only through Sparky's Quest
    effects: [{ on: 'passive', do: 'afterAttackDamageAllEnemies', params: { amount: 4 } }],
    text: '**Ricochet.** After this attacks, deal **4** damage to all enemies.',
    goldenText: '**Ricochet.** After this attacks, deal **8** damage to all enemies.',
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
    effects: [{ on: 'onConsume', do: 'onConsumeBuffOthers', params: { tribe: 'demon', attack: 4, health: 6 } }],
    text: 'After a friendly Demon **Consumes**, give your other minions **+4/+6**.',
    goldenText: 'After a friendly Demon **Consumes**, give your other minions **+8/+12**.',
  },
  {
    // Any landed hit on one of YOUR minions (an enemy attack or effect, your own self-damage, Backdraft itself), in both
    // phases, gives that minion +4/+4 for good (owner rework 2026-11-30). A Ward-absorbed hit is not damage taken. The
    // buff lands before the hit's death check, as the old Backdraft's did (an open owner question, see the rule).
    id: 'dm_backdraft',
    name: 'Backdraft',
    tribe: 'demon',
    tier: 6,
    attack: 5,
    health: 8,
    keywords: [],
    effects: [{ on: 'onDamaged', do: 'onFriendlyDamagedBuffVictim', params: { attack: 4, health: 4 } }],
    text: 'When a friendly minion takes damage, give it **+4/+4** permanently.',
    goldenText: 'When a friendly minion takes damage, give it **+8/+8** permanently.',
  },
  {
    // A friendly Demon that takes a landed hit throws 3 damage at 3 random enemy minions. The damaged Demon is the
    // dealer, so it is Demon damage (Leech, Axeman, Rad Rachel and Pummel all hear it). Damage dealt by this effect
    // never triggers a Hellfire Tyrant, on either side.
    id: 'dm_hellfiretyrant',
    name: 'Hellfire Tyrant',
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
