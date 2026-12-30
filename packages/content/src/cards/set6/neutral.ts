import type { CardDef } from '@game/core';
import { fork } from './fork';
import { SET2_NEUTRAL } from '../set2/neutral';
import { SET5_NEUTRALS } from '../set5/neutral';
import { TIER7 } from '../set1/tier7';

/** Season 1 neutral: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's planner board. APPEND only. */

const base = (id: string): CardDef => {
  const def = [...SET5_NEUTRALS, ...SET2_NEUTRAL, ...TIER7].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 neutral: no shipped card '${id}' to fork`);
  return def;
};

export const SEASON1_NEUTRAL_FORKS: readonly CardDef[] = [
  // Paragon: +3/+3 to +2/+2, and the improve step follows the grant (+2/+2 a Rally). The live grant prints through
  // `summonBuffText` (base + this copy's accrual, x Gilded), keyed on the `improve` param, so the fork is covered.
  fork(base('n2_paragon'), {
    tier: 6, // tier 5 to 6, 6/6 to 8/8 (owner planner 2026-12-28)
    attack: 8,
    health: 8,
    effects: [{ on: 'onAttack', do: 'onRallyBuffOnePerTribe', params: { attack: 2, health: 2, improve: 2 } }],
    text: 'Whenever you trigger a **Rally**, give a friendly minion of each type **+2/+2** permanently and improve this.',
    goldenText: 'Whenever you trigger a **Rally**, give a friendly minion of each type **+4/+4** permanently and improve this.',
  }),
  // Fatecarver: +7/+7 to +4/+4, and it improves with Spell Power (`spellPower: true`, Grim's rule: the side's spell power is
  // added to the base per stat, then Gilded doubles the total). The live grant prints through `spellPowerEchoText`.
  fork(base('n2_fatecarver'), {
    tier: 5, // tier 6 to 5, 8/9 to 7/6 (owner planner 2026-12-28)
    attack: 7,
    health: 6,
    effects: [{ on: 'spellCast', do: 'onSpellCastBuffOnePerTribe', params: { attack: 4, health: 4, spellPower: true } }],
    text: 'When you cast a **Shop spell**, give a friendly minion of each type **+4/+4**. Improves with **Spell Power**.',
    goldenText: 'When you cast a **Shop spell**, give a friendly minion of each type **+8/+8**. Improves with **Spell Power**.',
  }),
  // Grand Architect: one more charge (Gilded 2, the aura doubles `uses`), and every activation is free (`free: true`, read
  // by `equipmentAuraOf`: the standing cost is 0 while it is on the board).
  fork(base('n2_grandarchitect'), {
    effects: [{ on: 'passive', do: 'equipmentUsesAndDiscount', params: { uses: 1, less: 0, free: true } }],
    text: 'Your **Equipment** gains an additional charge, and is **free**.',
    goldenText: 'Your **Equipment** gains **2** additional charges, and is **free**.',
  }),
  // Uron: End of Turns leave its families. Rallies and Start of Combats still trigger an additional time (stacking, Gilded 2).
  fork(base('uron'), {
    triggerMultiplier: { families: ['rally', 'startOfCombat'], extra: 1, stacks: true },
    text: 'Your **Rallies** and **Start of Combats** trigger an additional time.',
    goldenText: 'Your **Rallies** and **Start of Combats** trigger **2** additional times.',
  }),
  // ORCHESTRAL (owner planner 2026-12-29, R-S6-ORCHESTRAL-01): Conductor, Symphony and Phil Harmonic share ONE run-wide count of
  // improves (`orchestralImproves`). "Improve your Orchestral minions" adds one to it (Gilded two), every time it triggers, in the
  // Shop and in combat; each of them then gives its OWN `improve` more for every one (owner 2026-12-30).
  fork(base('n2_conductor'), {
    orchestral: true,
    effects: [{ on: 'onPlay', do: 'battlecryConductorAdjacent', params: { attack: 2, health: 2, improve: 2 } }],
    text: '**Orchestral.** **Shout:** give adjacent minions **+2/+2**. Improve your **Orchestral** minions.',
    goldenText: '**Orchestral.** **Shout:** give adjacent minions **+4/+4**. Improve your **Orchestral** minions.',
  }),
];

export const SEASON1_NEUTRAL_NEW: readonly CardDef[] = [
  {
    // SUBJECT 1 (owner planner 2026-12-21, planner n_mxup1gb65uu3a): All types, Charge. "This minion only gains stats when
    // adjacent minions do." Built as: it cannot gain stats from anything aimed at it; whenever a minion BESIDE it gains
    // stats (Attack or Health, the positive part), it gains the same. Both phases, at the one stat-gain chokepoint of each
    // (`addBuff` in the Shop, `ctx.buff` in combat), off the `adjacentGainsOnly` passive marker. Owner rulings 2026-12-21:
    // a gain passes on down a chain of adjacent Subject 1s, each taking one gain instance at most once (no bounce back); an
    // ENGRAVED Subject 1 keeps its combat stats like any Engraved minion. Gilded: it gains double (its own share only).
    id: 's6_n_subject1',
    name: 'Subject 1',
    tribe: 'neutral',
    tier: 7,
    attack: 1,
    health: 10,
    keywords: ['CH'],
    universalTribe: true,
    effects: [{ on: 'passive', do: 'adjacentGainsOnly', params: {} }],
    text: '**Charge.** This minion only gains stats when adjacent minions do.',
    goldenText: '**Charge.** This minion only gains stats when adjacent minions do. It gains **double**.',
  },
  {
    // SHELLY SHIELDS (owner planner 2026-12-21, planner n_mxuonnrhaje10): Taunt, and Yeti's throw-back to ONE random enemy
    // (`onDamagedReflectRandomEnemies`, the first landed hit each combat; combat only, the Shop has no enemies).
    // Gilded: the same hit goes to 2 random enemies (`goldenCount`).
    id: 's6_n_shellyshields',
    name: 'Shelly Shields',
    tribe: 'neutral',
    tier: 6,
    attack: 12,
    health: 2,
    keywords: ['T'],
    effects: [{ on: 'onDamaged', do: 'onDamagedReflectRandomEnemies', params: { count: 1, goldenCount: 2 } }],
    text: '**Taunt.** When this minion takes damage, deal it to a random enemy. **(Once per combat)**',
    goldenText: '**Taunt.** When this minion takes damage, deal it to **2** random enemies. **(Once per combat)**',
  },
  {
    // SYMPHONY (planner n_mxy3a34414z4h, Orchestral since 2026-12-29). 3 random friendly minions of different types.
    id: 's6_n_symphony',
    name: 'Symphony',
    tribe: 'neutral',
    tier: 3,
    attack: 3,
    health: 3,
    keywords: [],
    orchestral: true,
    effects: [{ on: 'onPlay', do: 'shoutBuffDifferentTypes', params: { count: 3, attack: 2, health: 2, improve: 2 } }],
    text: '**Orchestral.** **Shout:** give **3** minions of different types **+2/+2**. Improve your **Orchestral** minions.',
    goldenText: '**Orchestral.** **Shout:** give **3** minions of different types **+4/+4**. Improve your **Orchestral** minions.',
  },
  // ── RUNE REWARDS (owner planner 2026-12-22): `token`, so only their own rune (and a rare helpful Refresh) hands one over. ──
  {
    // EVERYTHING (planner n_everything01). It keeps its own stats; the aimed minion gains the same amount (`s6_disperse`).
    id: 's6_n_everything',
    name: 'Everything',
    tribe: 'neutral',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    universalTribe: true,
    token: true,
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_disperse' } }],
    text: "**Equip Disperse (3):** give a different friendly minion this minion's stats.",
    goldenText: "**Equip Disperse (3):** give a different friendly minion **double** this minion's stats.",
  },
  {
    // WICK (planner n_wick000001). A passive marker: the fight swaps it for a copy before the boards are built, the
    // Megamimic rule (core/combat/wick.ts). Combat only: the run keeps the 1/1. Gilded: the copy has double stats.
    id: 's6_n_wick',
    name: 'Wick',
    tribe: 'neutral',
    tier: 5,
    attack: 1,
    health: 1,
    keywords: [],
    token: true,
    effects: [{ on: 'passive', do: 'copyLeftAtCombat' }],
    text: '**Start of Combat:** become an exact copy of the minion to the left of this.',
    goldenText: '**Start of Combat:** become an exact copy of the minion to the left of this, with **double** stats.',
  },
  {
    // N-GIN 1 (planner n_ngin100001). Gilded: double their stats.
    id: 's6_n_ngin1',
    name: 'N-Gin 1',
    tribe: 'neutral',
    tier: 5,
    attack: 8,
    health: 8,
    keywords: [],
    token: true,
    effects: [{ on: 'startOfCombat', do: 'scGainAdjacentStats' }],
    text: '**Start of Combat:** gain the stats of adjacent minions.',
    goldenText: '**Start of Combat:** gain **double** the stats of adjacent minions.',
  },
  {
    // PHIL HARMONIC (planner n_my8t6tour2jhl, 2026-12-29; full name from Mike the same day, the id stays). The season's
    // Beast is the one called just Phil (`s6_b_phil`).
    id: 's6_n_phil',
    name: 'Phil Harmonic',
    tribe: 'neutral',
    tier: 2,
    attack: 4,
    health: 2,
    keywords: [],
    orchestral: true,
    effects: [{ on: 'onSell', do: 'sellBuffAllImprove', params: { attack: 1, health: 1, improve: 1 } }],
    text: '**Orchestral.** **Sell:** give your minions **+1/+1** and improve your **Orchestral** minions.',
    goldenText: '**Orchestral.** **Sell:** give your minions **+2/+2** and improve your **Orchestral** minions.',
  },
  {
    // CHAMBER (planner n_my8szg8mawsmj, 2026-12-29). Not Orchestral itself: it only hands them out.
    id: 's6_n_chamber',
    name: 'Chamber',
    tribe: 'neutral',
    tier: 5,
    attack: 5,
    health: 7,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'battlecryGainRandomMinion', params: { filter: 'orchestral', count: 1 } }],
    text: '**End of Turn:** get a random **Orchestral** minion.',
    goldenText: '**End of Turn:** get **2** random **Orchestral** minions.',
  },
];
