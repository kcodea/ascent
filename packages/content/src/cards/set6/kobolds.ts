import type { CardDef } from '@game/core';
import { fork } from './fork';
import { SET2_KOBOLDS } from '../set2/kobolds';
import { SET3_KOBOLDS } from '../set3/kobolds';
import { SET5_KOBOLDS } from '../set5/kobolds';

/** Season 1 kobolds: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's planner board. APPEND only. */

const base = (id: string): CardDef => {
  const def = [...SET5_KOBOLDS, ...SET2_KOBOLDS, ...SET3_KOBOLDS].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 kobolds: no shipped card '${id}' to fork`);
  return def;
};

export const SEASON1_KOBOLDS_FORKS: readonly CardDef[] = [
  // Gemling: End of Turn, your Rubies +1/+1 FIRST (so the Veinstorm Rubies are minted at the new value), then Veinstorm.
  // The Ruby Transfer grant is gone. Gilded: +2/+2 and two Veinstorm casts (one beat each, the shipped gilding).
  fork(base('k_gemline'), {
    effects: [
      { on: 'endOfTurn', do: 'rubyStatGain', params: { attack: 1, health: 1 } },
      { on: 'endOfTurn', do: 'castSpell', params: { spellId: 'veinstorm', times: 1 } },
    ],
    text: '**End of Turn:** give your **Rubies +1/+1** and cast **Veinstorm**.',
    goldenText: '**End of Turn:** give your **Rubies +2/+2** and cast **Veinstorm** twice.',
  }),
  // Livewire: Tier 5 to Tier 6, Kobold/Dragon, and its two random Rubies go to ANY other friendly minions (no tribe filter).
  fork(base('k3_runespark'), {
    tier: 6,
    tribe2: 'dragon',
    effects: [{ on: 'spellCast', do: 'onSpellCastPlayRubiesSelfAndRandomTribe', params: { count: 1, others: 2 } }],
    text: 'Whenever you cast a **Shop spell**, cast a **Ruby** on this and 2 other random minions.',
    goldenText: 'Whenever you cast a **Shop spell**, cast **2 Rubies** on this and 2 other random minions.',
  }),
  // Prospector: 1 Ruby to 2 (Gilded 4).
  fork(base('k_chipwick'), {
    effects: [{ on: 'onPlay', do: 'getRubies', params: { count: 2 } }],
    text: '**Shout:** get **2 Rubies**.',
    goldenText: '**Shout:** get **4 Rubies**.',
  }),
  // Rookie: 1/3 to 2/3. The Quest is 6 Rubies, as on the base (owner 2026-12-24; Season 1 opened at 4). The Discover offers Tier 2 or 3 (owner 2026-12-24; was Tier 3 only).
  fork(base('k_rookieminer'), {
    attack: 2,
    quest: { goal: { kind: 'rubies', count: 6 }, reward: { kind: 'discover', tier: 3, minTier: 2, tribe: 'kobold' } },
    text: '**Quest:** get **6 Rubies**. **Reward:** **Discover** a **Kobold** from **Tier 2 or 3**.',
    goldenText: '**Quest:** get **6 Rubies**. **Reward:** **Discover 2 Kobolds** from **Tier 2 or 3**.',
  }),
];

export const SEASON1_KOBOLDS_NEW: readonly CardDef[] = [
  {
    // HARRY (owner planner 2026-12-21, planner n_mxtwtoijvelvq): Ward and Rise, and an Echo that casts a Ruby on a random
    // OTHER friendly minion (`deathrattlePlayRubiesRandomFriendly`, both phases). With Rise it Echoes on each death.
    // Gilded: 2 Rubies, each on its own random pick.
    id: 's6_k_harry',
    name: 'Harry',
    tribe: 'kobold',
    tier: 2,
    attack: 4, // owner planner 2026-12-23 (was 3)
    health: 1,
    keywords: ['DS', 'R'],
    effects: [{ on: 'onDeath', do: 'deathrattlePlayRubiesRandomFriendly', params: { count: 1 } }],
    text: '**Ward. Rise. Echo:** cast a **Ruby** on a friendly minion.',
    goldenText: '**Ward. Rise. Echo:** cast **2 Rubies** on friendly minions.',
  },
  {
    // DANNY (owner planner 2026-12-21, planner n_mxtunjhh2yzya): every Ruby cast ON Danny casts once more
    // (`rubyOnSelfExtraCast`, read at the Shop's `fireOnRubyPlayed` and combat's `playRubyOn`). Gilded: 2 more.
    id: 's6_k_danny',
    name: 'Danny',
    tribe: 'kobold',
    tier: 5,
    attack: 7,
    health: 7,
    keywords: [],
    effects: [],
    rubyOnSelfExtraCast: 1,
    text: '**Rubies** cast on this cast an additional time.',
    goldenText: '**Rubies** cast on this cast **2 additional** times.',
  },
  {
    // DAVID (owner planner 2026-12-21, planner n_mxtuyccf04u49): Avenge (4), get a Facetwright (the set 2 Ruby spell),
    // Arcane Weaver's `avengeGrantSpell`. Gilded: 2.
    id: 's6_k_david',
    name: 'David',
    tribe: 'kobold',
    tier: 5,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [{ on: 'avenge', do: 'avengeGrantSpell', params: { count: 4, cardId: 'facetwright' } }],
    text: '**Avenge (4):** get a **Facetwright**.',
    goldenText: '**Avenge (4):** get **2 Facetwrights**.',
  },
  {
    // THEO (owner planner 2026-12-21, planner n_mxtv6k5d9zxzd): Backdraft's trigger (any friendly minion takes a landed
    // hit, Theo included) with Kobe's permanent Ruby: one on the hurt minion and one on Theo (`onFriendlyDamagedRubyVictimAndSelf`,
    // both phases). Gilded: 2 on each.
    id: 's6_k_theo',
    name: 'Theo',
    tribe: 'kobold',
    tribe2: 'beast',
    tier: 6,
    attack: 4,
    health: 12,
    keywords: [],
    effects: [{ on: 'onDamaged', do: 'onFriendlyDamagedRubyVictimAndSelf', params: { count: 1 } }],
    text: 'When a friendly minion takes damage, cast a **permanent Ruby** on it and this.',
    goldenText: 'When a friendly minion takes damage, cast **2 permanent Rubies** on it and this.',
  },
  {
    // SOULMINER (owner planner 2026-12-21, planner n_mxtwch5aa6ekt): Shout, 2 Rubies, then Ruby Transfer's steal off
    // the adjacent minions. AIMED since 2026-12-23 (owner planner: "this should be a target minion, so it targets a minion
    // when played"; it was itself): the Rubies and the steal land on the minion you pick. Gilded: 4 Rubies, the same steal.
    id: 's6_k_soulminer',
    name: 'Soulminer',
    tribe: 'kobold',
    tier: 3,
    attack: 1,
    health: 1,
    keywords: [],
    target: 'friendly',
    effects: [{ on: 'onPlay', do: 'battlecryRubiesTargetStealAdjacent', params: { count: 2 } }],
    text: '**Shout:** cast **2 Rubies** on a friendly minion, and transfer **Rubies** from adjacent minions to it.',
    goldenText: '**Shout:** cast **4 Rubies** on a friendly minion, and transfer **Rubies** from adjacent minions to it.',
  },
];
