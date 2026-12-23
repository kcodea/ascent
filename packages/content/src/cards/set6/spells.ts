import type { CardDef } from '@game/core';
import { fork } from './fork';
import { SPELLS } from '../set1/spells';
import { SET2_SPELLS } from '../set2/spells';
import { SET3_SPELLS } from '../set3/spells';
import { SET5_SPELLS } from '../set5/spells';

const base = (id: string): CardDef => {
  const def = [...SET5_SPELLS, ...SET3_SPELLS, ...SET2_SPELLS, ...SPELLS].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 spells fork a base card '${id}' that no source list provides`);
  return def;
};

/** A Tier move and nothing else: the fork keeps every effect and its text. */
const retier = (id: string, tier: CardDef['tier']): CardDef => fork(base(id), { tier });

/**
 * Season 1 spells: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's
 * planner board (2026-12-21). APPEND only.
 *
 * Code that names a spell by id (a rune's grant or double, the Choose Both runes, Living Growth, Red Storm, Lassoing,
 * the live-text helpers) compares through `season1ForkBase`, or lists the fork beside the base in `core`, so each fork
 * behaves exactly like its base everywhere the base is named. Spells are never Gilded.
 */
export const SEASON1_SPELLS_FORKS: readonly CardDef[] = [
  // OVERFLOWING CRYPT: 2 Skeletons -> 3. Joins the season through the scaffold's import list, as this fork.
  fork(base('sp_overflowingcrypt'), {
    effects: [{ on: 'cast', do: 'spellSkeletonsNextCombat', params: { count: 3 } }],
    text: '**Start of Combat:** summon **3 Skeletons**.',
  }),
  // LASSO: Tier 3 -> 2 ("tavern" reads "Shop").
  fork(base('lasso'), { tier: 2, text: 'Steal a random minion from the Shop.' }),
  // PATCH JOB: +1/+1 plus +2/+2 per 6 Gold -> +2/+2 plus +2/+2 per 3 Gold. The live total prints in place
  // (`spellDisplayText`'s Patch Job branch reads these params).
  fork(base('patchjob'), {
    effects: [{ on: 'cast', do: 'spellBuffTargetPerGold', params: { gold: 3, attack: 2, health: 2, baseAttack: 2, baseHealth: 2 } }],
    text: 'Give a minion **+2/+2**, plus **+2/+2** for every **3 Gold** spent this turn.',
  }),
  retier('rallyoffensive', 5),
  retier('shatter', 2),
  retier('sp_tuneup', 2),
  retier('fronttoback', 3),
  // HOARDFLAME: Tier 4 -> 2, +4/+4 plus +1/+1 per Dragon -> +3/+3 plus +3/+3 per Dragon played this turn. The live
  // total prints in place (`spellDisplayText`'s Hoardflame branch reads these params).
  fork(base('hoardflame'), {
    tier: 2,
    effects: [{ on: 'cast', do: 'spellBuffPerDragonPlayed', params: { attack: 3, health: 3, perAttack: 3, perHealth: 3 } }],
    text: 'Give a minion **+3/+3**, plus **+3/+3** for each **Dragon** you played this turn.',
  }),
  retier('sp_pocketchange', 3),
  retier('seconddraft', 5),
  // CORPSE BOARD: Tier 5 -> 4 (and the article reads right once "Deathrattle" prints as "Echo").
  fork(base('corpseboard'), { tier: 4, text: '**Discover** an **Echo** minion.' }),
  retier('sp_gamble', 4),
  retier('perfectvision', 4),
  retier('sigilkinship', 6),
  retier('strangerevision', 4),
  // ELEVATION RITUAL: 2 Gold -> 1.
  fork(base('elevationritual'), { cost: 1 }),
  retier('facetwright', 2),
  retier('veinstorm', 3),
  retier('rubytransfer', 4),
  retier('growth', 1),
  retier('mend', 3),
  retier('refreshtexts', 1),
  // APPLES: this shop +2/+4 -> +2/+3; 2 random friendly minions +1/+1 -> +1/+2.
  fork(base('apples'), {
    chooseOne: [
      { text: 'Give **this shop +2/+3**.', effects: [{ on: 'cast', do: 'spellBuffTavern', params: { attack: 2, health: 3 } }] },
      { text: 'Give **2 random friendly minions +1/+2**.', effects: [{ on: 'cast', do: 'spellBuffRandomFriendlies', params: { count: 2, attack: 1, health: 2 } }] },
    ],
    text: '**Choose One:** Give **this shop +2/+3**, or **2 random friendly minions +1/+2**.',
  }),
  // BULWARK: the same +1 Health and Taunt, worded as Health.
  fork(base('bulwark'), { text: 'Give a minion **+1 Health** and **Taunt**.' }),
];

export const SEASON1_SPELLS_NEW: readonly CardDef[] = [
  {
    // BLOODLETTING (owner planner 2026-12-21): a Tier 6 BEAST spell (tribe-gated: offered only in runs with Beasts).
    // Every friendly minion takes 1 damage, then +2/+2, through `woundAll` (R-WOUND-01: the hits, their damage-taken
    // reactions, then the Health), so it is never lethal and every hit wakes the Beasts that answer damage. A stat
    // spell: spell power folds into the +2/+2 (the `spellBuff` family), and the printed value goes live with it.
    id: 's6_sp_bloodletting',
    name: 'Bloodletting',
    tribe: 'beast',
    tier: 6,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    effects: [{ on: 'cast', do: 'spellBuffAllWound', params: { damage: 1, attack: 2, health: 2 } }],
    text: 'Deal **1** damage to your minions, then give them **+2/+2**.',
  },
  {
    // ENGRAVE (owner planner 2026-12-22, planner n_mxywhfz55fnn1): Engraved for ONE fight, Last Stand's bank. What the
    // minion gains in that fight stays, the way any Engraved minion keeps it (R-ENGRAVE-05).
    id: 's6_sp_engrave',
    name: 'Engrave',
    tribe: 'neutral',
    tier: 6,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 4,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellGrantKeywordNextCombat', params: { keyword: 'EG', label: 'Engrave' } }],
    text: '**Engrave** a friendly minion for the next combat.',
  },
];
