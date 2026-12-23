import type { CardDef } from '@game/core';
import { fork } from './fork';
import { SET2_DRAGONS } from '../set2/dragons';
import { SET3_DRAGONS } from '../set3/dragons';
import { SET5_DRAGONS } from '../set5/dragons';

/** Season 1 dragons: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's planner board. APPEND only. */

const base = (id: string): CardDef => {
  const def = [...SET5_DRAGONS, ...SET2_DRAGONS, ...SET3_DRAGONS].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 dragons: no shipped card '${id}' to fork`);
  return def;
};

export const SEASON1_DRAGONS_FORKS: readonly CardDef[] = [
  // Spark: 2/1 to 2/2 (owner planner 2026-12-21).
  fork(base('d2_spark'), { health: 2 }),
  // Sparkscale: Tier 2 1/2 to Tier 3 2/4.
  fork(base('d2_sparkscale'), { tier: 3, attack: 2, health: 4 }),
  // Chorus Drake: Tier 3 3/4 to Tier 2 2/3.
  fork(base('d2_chorus'), { tier: 2, attack: 2, health: 3 }),
  // Earthbreaker: 4/3 to 4/2. Rune of Earthquaking names the base id; the fork is listed beside it (factories.ts, recruit.ts, cardText.ts).
  fork(base('d2_scalechanter'), { health: 2 }),
  // Picky Dragon: Dragon to Dragon/Beast.
  fork(base('d3_choosey'), { tribe2: 'beast' }),
  // Flamebeat Drake: Tier 5 to Tier 4.
  fork(base('d2_flamebeat'), { tier: 4 }),
  // Sunscale: Tier 6 to Tier 5.
  fork(base('d2_sunscale'), { tier: 5 }),
  // Suulo is called Smolder again (the name it had before the 2026-12-14 Cascades renames). It still evolves into Flashover.
  fork(base('d2_flashover'), { name: 'Smolder' }),
  // Vellum: Royal Edict costs 1 Gold (was 2) and improves Shop spells by +3/+3 (was +2/+2). Its own Equipment def,
  // `s6_royal_edict` (equipment.ts), so the shipped Vellum keeps its numbers.
  fork(base('d3_vellum'), {
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_royal_edict' } }],
    text: '**Equip Royal Edict (1):** Improve your **Shop spells** by **+3/+3**. Your next **Shop spell** this turn casts twice.',
    goldenText: '**Equip Royal Edict (1):** Improve your **Shop spells** by **+6/+6**. Your next **Shop spell** this turn casts **3** times.',
  }),
];

export const SEASON1_DRAGONS_NEW: readonly CardDef[] = [
  {
    // SUULOMADES (owner planner 2026-12-21, planner n_mxtycn5tm5f81): the Dragon-only Yazzus. A targeted spell cast from
    // hand on a Dragon (Shop spell, Ruby, aimed Whisper) casts once more per copy (`dragonTargetExtraCast`, read by
    // `dragonTargetExtraCasts` in sim). Gilded: 2 additional times, the Yazzus gilding.
    id: 's6_suulomades',
    name: 'Suulomades',
    tribe: 'dragon',
    tier: 6,
    attack: 7,
    health: 8,
    keywords: [],
    effects: [],
    dragonTargetExtraCast: 1,
    text: 'Your targeted **spells** cast on **Dragons** from hand cast **an additional** time.',
    goldenText: 'Your targeted **spells** cast on **Dragons** from hand cast **2 additional** times.',
  },
  {
    // EUGIE (owner planner 2026-12-21, planner n_mxupuhhiz9emk): a Quest minion. Counts every card added to your hand
    // (`gainCard`, the `fireOnGainCard` chokepoint); pays a random Shout minion at or below your Shop tier
    // (`randomMinion`). Gilded: the same goal, two Shout minions (the Quest rule: a Gilded Quest doubles the numbers).
    id: 's6_eugie',
    name: 'Eugie',
    tribe: 'dragon',
    tribe2: 'dwarf',
    tier: 1,
    attack: 3,
    health: 2,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'gainCard', count: 7 }, reward: { kind: 'randomMinion', filter: 'shout' } },
    text: '**Quest:** add **7 cards** to your hand. **Reward:** get a random **Shout** minion.',
    goldenText: '**Quest:** add **7 cards** to your hand. **Reward:** get **2** random **Shout** minions.',
  },
  // ── RUNE REWARDS (owner planner 2026-12-22): `token`, so only their own rune (and a rare helpful Refresh) hands one over. ──
  {
    // ELDER SHRIEKER (planner n_eldershriek1). Djinni's power as an Equipment (`s6_shriek`).
    id: 's6_eldershrieker',
    name: 'Elder Shrieker',
    tribe: 'dragon',
    tier: 5,
    attack: 8,
    health: 8,
    keywords: [],
    token: true,
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_shriek' } }],
    text: '**Equip Shriek (3):** trigger your **End of Turn** effects.',
    goldenText: '**Equip Shriek (3):** trigger your **End of Turn** effects **twice**.',
  },
  {
    // RECYCLER (planner n_recycler01). The sold minion's printed Tier counts. Gilded: 2 minions.
    id: 's6_recycler',
    name: 'Recycler',
    tribe: 'dragon',
    tribe2: 'spirit',
    tier: 3,
    attack: 2,
    health: 3,
    keywords: [],
    token: true,
    effects: [{ on: 'minionSold', do: 'minionSoldOfTierGetMinion', params: { soldTier: 2, tier: 1, count: 1 } }],
    text: 'When you **Sell** a **Tier 2** minion, get a random minion from **Tier 1**.',
    goldenText: 'When you **Sell** a **Tier 2** minion, get **2** random minions from **Tier 1**.',
  },
];
