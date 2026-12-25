import type { CardDef } from '@game/core';
import { fork } from './fork';
import { SET2_DWARVES, SET2_DWARF_RUNE_MINIONS, SET2_DWARF_TOKENS } from '../set2/dwarves';
import { SET3_DWARVES } from '../set3/dwarves';
import { SET5_DWARVES } from '../set5/dwarves';

const base = (id: string): CardDef => {
  const def = [...SET2_DWARVES, ...SET2_DWARF_TOKENS, ...SET2_DWARF_RUNE_MINIONS, ...SET3_DWARVES, ...SET5_DWARVES].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 dwarves fork a base card '${id}' that no source list provides`);
  return def;
};

/**
 * Season 1 dwarves: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's
 * planner board (2026-12-21). APPEND only.
 */
export const SEASON1_DWARVES_FORKS: readonly CardDef[] = [
  // SAILSEY: its own Sell became a sale WATCHER (`minionSold`: any minion you Sell while it stands on the board, never its
  // own sale, which has already left). The shared tribe buff, itself included, permanent (a Shop buff). 3/1 -> 1/4 -> 2/5 (owner planner 2026-12-23).
  fork(base('dw3_salezarsails'), {
    attack: 2,
    health: 5,
    effects: [{ on: 'minionSold', do: 'battlecryBuffTribe', params: { tribe: 'dwarf', attack: 1, health: 2 } }],
    text: 'When you **Sell** a minion, give your **Dwarves +1/+2**.',
    goldenText: 'When you **Sell** a minion, give your **Dwarves +2/+4**.',
  }),
  // PIGGY: Sell 6 -> Sell 5; 2 Attack (owner planner 2026-12-23).
  fork(base('dw_piggy'), {
    attack: 2,
    quest: { goal: { kind: 'sell', count: 5 }, reward: { kind: 'maxGold', amount: 1 } },
    text: '**Quest:** **Sell 5** minions. **Reward:** **+1 max Gold**.',
    goldenText: '**Quest:** **Sell 5** minions. **Reward:** **+2 max Gold**.',
  }),
  // POURMAN: the Keg GETS the Ale (to hand) instead of casting it. Its own Equipment, `s6_pourmans_keg` (equipment.ts).
  // 3 Attack (owner planner 2026-12-23).
  fork(base('dw3_pourman'), {
    attack: 3,
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_pourmans_keg' } }],
    text: "**Equip Pourman's Keg (1):** get a random **Dwarven Ale**.",
    goldenText: "**Equip Pourman's Keg (1):** get **2 random Dwarven Ales**.",
  }),
  // BRUNNI: 3/2 -> 5/2.
  fork(base('dw_brunni'), { attack: 5 }),
  // PLUCK: Tier 3 -> 2, spend 35 -> 30 Gold.
  fork(base('dw_goldminer'), {
    tier: 2,
    health: 5, // owner planner 2026-12-23 (was 4)
    quest: { goal: { kind: 'goldSpent', count: 30 }, reward: { kind: 'discover', tier: 5, tribe: 'dwarf' } },
    text: '**Quest:** spend **30 Gold**. **Reward:** **Discover** a **Tier 5 Dwarf**.',
    goldenText: '**Quest:** spend **30 Gold**. **Reward:** **Discover 2 Tier 5 Dwarves**.',
  }),
  // WARDKEEPER: 6/4 -> 6/2.
  fork(base('dw_wardkeeper'), { health: 2 }),
  // BLADE THROWER: Tier 4 6/5 -> Tier 3 4/4.
  fork(base('dw_bladethrower'), { tier: 3, attack: 4, health: 4 }),
  // RUSHING SOLDIER: the Charging Soldier token under its new name (owner 2026-12-19: "rename charging soldiers to rushing
  // soldier", so it does not read as the Charge keyword). Same 3/1 body that attacks immediately.
  fork(base('dw_soldier'), {
    name: 'Rushing Soldier',
  }),
  // ANVILSHADE: summons the Rushing Soldier above. Mechanics unchanged.
  fork(base('dw_anvilshade'), {
    effects: [{ on: 'onDeath', do: 'echoSummonInheritAttackAndCharge', params: { token: 's6_dw_soldier', count: 1 } }],
    text: "**Echo:** summon a **Rushing Soldier** that gains this minion's **Attack** and attacks immediately.",
    goldenText: "**Echo:** summon **2 Rushing Soldiers** that gain this minion's **Attack** and attack immediately.",
  }),
  // CHAMPION INU: Tier 5 6/8 -> Tier 4 6/5, the grant +2/+2 -> +2/+3.
  fork(base('dw3_championinu'), {
    tier: 4,
    health: 5,
    effects: [{ on: 'spellCast', do: 'spellCastBuffAll', params: { tribe: 'dwarf', attack: 2, health: 3, aleOnly: true } }],
    text: 'After you cast a **Dwarven Ale**, give your **Dwarves +2/+3**.',
    goldenText: 'After you cast a **Dwarven Ale**, give your **Dwarves +4/+6**.',
  }),
  // CHEF GARY TOAST: a Dwarf played still triggers it, but the buff now lands on EVERY friendly minion (`buffTribe: 'all'`),
  // +6/+5 -> +2/+3.
  fork(base('dw_chef'), {
    effects: [{ on: 'onSummon', do: 'onTribeSummonedBuffTribe', params: { tribe: 'dwarf', buffTribe: 'all', attack: 2, health: 3 } }],
    text: 'Whenever you play a **Dwarf**, give your minions **+2/+3**.',
    goldenText: 'Whenever you play a **Dwarf**, give your minions **+4/+6**.',
  }),
  // DWARF KING, BRILL: Tier 6 5/8 -> Tier 7 8/10. High King's 8-Gold rule follows the fork (`goldSpentEvery` reads the
  // base id through `season1ForkBase`), and the rune's grant resolves to it (`SET_FORKS.set6`).
  fork(base('dw_brill'), { tier: 7, attack: 8, health: 10 }),
  // VALYOU: every 4 triggers 2 Gold -> every 3 triggers 1 Gold.
  fork(base('dw3_valyou'), {
    effects: [{ on: 'minionSold', do: 'minionSoldBuffSelf', params: { attack: 3, health: 3, count: 3, gold: 1 } }],
    text: 'When you **Sell** a minion, gain **+3/+3**. Every **3** triggers also grants **1 Gold**.',
    goldenText: 'When you **Sell** a minion, gain **+6/+6**. Every **3** triggers also grants **2 Gold**.',
  }),
  // TANKERCHIEF: Tier 7 8/14 -> Tier 6 5/11.
  fork(base('dw3_tankerchief'), { tier: 6, attack: 5, health: 11 }),
];

export const SEASON1_DWARVES_NEW: readonly CardDef[] = [
  {
    // CHARLIE (owner planner 2026-12-19, the first Charge card): Charge (R-CHARGE-01, half the hit back on its own swings),
    // and every 4 swings by OTHER minions, either side, it strikes out of turn (`anyAttacksAttackNow`). Gilded: two strikes.
    id: 's6_dw_charlie',
    name: 'Charlie',
    tribe: 'dwarf',
    tier: 5,
    attack: 6,
    health: 10,
    keywords: ['CH'],
    effects: [{ on: 'onAttack', do: 'anyAttacksAttackNow', params: { every: 4 } }],
    text: '**Charge.** After **4** minions attack, this attacks.',
    goldenText: '**Charge.** After **4** minions attack, this attacks **twice**.',
  },
];
