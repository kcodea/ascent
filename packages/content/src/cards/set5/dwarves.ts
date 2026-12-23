import type { CardDef } from '@game/core';

/**
 * CASCADES, 2026-11-29 (owner roster): five Dwarves, four of them Quest minions and one an Equip minion. A
 * list of its own, APPENDED at the very end of Cascades' `own`, so no position moves. Quest rules: docs/GAME-RULES.md,
 * "Quest (minion keyword)". Dwarves count Gold SPENT, so their Quests do too.
 */
export const SET5_DWARVES: CardDef[] = [
  {
    // PIGGY: sell 6 minions while it stands on your board (owner balance 2026-12-10; was: spend 20 Gold), then +1 max
    // Gold (above the cap; owner balance 2026-12-11, was +2). Gilded: +2.
    id: 'dw_piggy',
    name: 'Piggy',
    tribe: 'dwarf',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'sell', count: 6 }, reward: { kind: 'maxGold', amount: 1 } },
    text: '**Quest:** **Sell 6** minions. **Reward:** **+1 max Gold**.',
    goldenText: '**Quest:** **Sell 6** minions. **Reward:** **+2 max Gold**.',
  },
  {
    // GOLD MINER: spend 35 Gold (owner balance 2026-12-11, was 25), then Discover a Tier 5 Dwarf (exactly Tier 5). Gilded: two Discovers.
    id: 'dw_goldminer',
    name: 'Pluck',
    tribe: 'dwarf',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 35 }, reward: { kind: 'discover', tier: 5, tribe: 'dwarf' } },
    text: '**Quest:** spend **35 Gold**. **Reward:** **Discover** a **Tier 5 Dwarf**.',
    goldenText: '**Quest:** spend **35 Gold**. **Reward:** **Discover 2 Tier 5 Dwarves**.',
  },
  {
    // RECRUITER: Equip Enlistment (2 Gold): Discover a Dwarf at or below your Shop Tier (owner planner 2026-12-23; it was
    // a random Dwarf). Gilded: two Discovers.
    id: 'dw_recruiter',
    name: 'Recruiter',
    tribe: 'dwarf',
    tier: 4,
    attack: 4,
    health: 6, // was 4 (owner planner 2026-12-23)
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'enlistment' } }],
    text: '**Equip Enlistment (2):** **Discover** a **Dwarf**.',
    goldenText: '**Equip Enlistment (2):** **Discover 2 Dwarves**.',
  },
  {
    // YOUNG THANE: 15 stat gains landing on THIS minion (Shop and combat, one per gain), then it evolves into War Thane
    // on the spot, keeping its body. The evolve is the same for a Gilded copy (a keyword does not double).
    id: 'dw_youngthane',
    name: 'Young Thane',
    tribe: 'dwarf',
    tier: 4,
    attack: 5,
    health: 5, // was 4 (owner planner 2026-12-23)
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'buffed', count: 15 }, reward: { kind: 'evolve', into: 'dw_warthane' } },
    text: 'When this is buffed **15** times, **Evolve** into **War Thane**.',
    goldenText: 'When this is buffed **15** times, **Evolve** into **War Thane**.',
  },
  {
    // VAULT GUARD: Taunt. Spend 40 Gold, then it evolves into Vault Lord. The Quest is the same for a Gilded copy; the
    // Gilded Vault Lord it becomes gives double the enemy's Attack.
    id: 'dw_vaultguard',
    name: 'Vault Guard',
    tribe: 'dwarf',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['T'],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 40 }, reward: { kind: 'evolve', into: 'dw_vaultlord' } },
    text: '**Taunt.** When you spend **40 Gold**, **Evolve** into **Vault Lord**.',
    goldenText: '**Taunt.** When you spend **40 Gold**, **Evolve** into **Vault Lord**.',
  },
];

/** The forms the 2026-11-29 Dwarf Quests evolve into. `token: true`: never drawable, reached only by the evolve. An
 *  evolve keeps the body (stats, buffs, Gilded) and adds the form's printed keywords, so these stats are only what a
 *  preview shows. */
export const SET5_DWARF_FORMS: CardDef[] = [
  {
    id: 'dw_warthane',
    name: 'War Thane',
    tribe: 'dwarf',
    tier: 4,
    attack: 5,
    health: 4,
    // Owner balance 2026-12-15: "war thane -> Flurry. Rally: Gain +4/+4 permanently." (was Flurry + Ward, no effect).
    keywords: ['W', 'RL'],
    effects: [{ on: 'onAttack', do: 'rallyBuffSelf', params: { attack: 4, health: 4, permanent: true } }],
    token: true,
    text: '**Flurry. Rally:** gain **+4/+4** permanently.',
    goldenText: '**Flurry. Rally:** gain **+8/+8** permanently.',
  },
  {
    // Owner planner 2026-12-23 (was Taunt + Ward, "Every 10 Gold spent, gain +5/+5"). A marker the attack resolver reads
    // (R-VAULT-LORD-01): the attacker's Attack as it swings goes to both living neighbours, this combat only.
    id: 'dw_vaultlord',
    name: 'Vault Lord',
    tribe: 'dwarf',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['T', 'DS', 'RW'],
    effects: [{ on: 'passive', do: 'whenAttackedGiveAttackAdjacent' }],
    token: true,
    text: "**Taunt. Resilient Ward.** When this is attacked, give the enemy's **Attack** to adjacent minions.",
    goldenText: "**Taunt. Resilient Ward.** When this is attacked, give **double** the enemy's **Attack** to adjacent minions.",
  },
];
