import type { CardDef } from '@game/core';

/**
 * CASCADES, 2026-11-29 (owner roster): five Dwarves, four of them Quest minions and one an Equip minion. A
 * list of its own, APPENDED at the very end of Cascades' `own`, so no position moves. Quest rules: docs/GAME-RULES.md,
 * "Quest (minion keyword)". Dwarves count Gold SPENT, so their Quests do too.
 */
export const SET5_DWARVES: CardDef[] = [
  {
    // PIGGY: spend 20 Gold while it stands on your board, then +2 max Gold (above the cap). Gilded: +4.
    id: 'dw_piggy',
    name: 'Piggy',
    tribe: 'dwarf',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 20 }, reward: { kind: 'maxGold', amount: 2 } },
    text: '**Quest:** spend **20 Gold**. **Reward:** **+2 max Gold**.',
    goldenText: '**Quest:** spend **20 Gold**. **Reward:** **+4 max Gold**.',
  },
  {
    // GOLD MINER: spend 25 Gold, then Discover a Tier 5 Dwarf (exactly Tier 5). Gilded: two Discovers.
    id: 'dw_goldminer',
    name: 'Gold Miner',
    tribe: 'dwarf',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 25 }, reward: { kind: 'discover', tier: 5, tribe: 'dwarf' } },
    text: '**Quest:** spend **25 Gold**. **Reward:** **Discover** a **Tier 5 Dwarf**.',
    goldenText: '**Quest:** spend **25 Gold**. **Reward:** **Discover 2 Tier 5 Dwarves**.',
  },
  {
    // RECRUITER: Equip Enlistment (2 Gold): a random Dwarf from the run's pool, at or below your Shop Tier (Brill's
    // rule for "get a random Dwarf"). Gilded: two.
    id: 'dw_recruiter',
    name: 'Recruiter',
    tribe: 'dwarf',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'enlistment' } }],
    text: '**Equip Enlistment (2):** get a random **Dwarf**.',
    goldenText: '**Equip Enlistment (2):** get **2** random **Dwarves**.',
  },
  {
    // YOUNG THANE: 15 stat gains landing on THIS minion (Shop and combat, one per gain), then it evolves into War Thane
    // on the spot, keeping its body. The evolve is the same for a Gilded copy (a keyword does not double).
    id: 'dw_youngthane',
    name: 'Young Thane',
    tribe: 'dwarf',
    tier: 4,
    attack: 5,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'buffed', count: 15 }, reward: { kind: 'evolve', into: 'dw_warthane' } },
    text: '**Quest:** buff this minion **15** times. **Reward:** evolve into **War Thane**: **Flurry. Ward.**',
    goldenText: '**Quest:** buff this minion **15** times. **Reward:** evolve into **War Thane**: **Flurry. Ward.**',
  },
  {
    // VAULT GUARD: Taunt. Spend 40 Gold, then it evolves into Vault Lord. The Quest is the same for a Gilded copy; the
    // Gilded Vault Lord it becomes gains +10/+10 per 10 Gold.
    id: 'dw_vaultguard',
    name: 'Vault Guard',
    tribe: 'dwarf',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['T'],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 40 }, reward: { kind: 'evolve', into: 'dw_vaultlord' } },
    text: '**Taunt.** **Quest:** spend **40 Gold**. **Reward:** evolve into **Vault Lord**: **Taunt. Ward.** Every **10 Gold** spent, gain **+5/+5**.',
    goldenText: '**Taunt.** **Quest:** spend **40 Gold**. **Reward:** evolve into **Vault Lord**: **Taunt. Ward.** Every **10 Gold** spent, gain **+10/+10**.',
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
    keywords: ['W', 'DS'],
    effects: [],
    token: true,
    text: '**Flurry. Ward.**',
    goldenText: '**Flurry. Ward.**',
  },
  {
    // The per-instance Gold meter (`goldTick`, counted by `applyGoldSpent`) starts at 0 the moment it evolves. The buff
    // is the trigger-agnostic self buff Big Brain Billy uses.
    id: 'dw_vaultlord',
    name: 'Vault Lord',
    tribe: 'dwarf',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['T', 'DS'],
    effects: [{ on: 'goldSpent', do: 'spellCastBuffSelf', params: { every: 10, attack: 5, health: 5 } }],
    token: true,
    text: '**Taunt. Ward.** Every **10 Gold** spent, gain **+5/+5**.',
    goldenText: '**Taunt. Ward.** Every **10 Gold** spent, gain **+10/+10**.',
  },
];
