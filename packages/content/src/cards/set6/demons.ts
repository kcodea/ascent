import type { CardDef } from '@game/core';
import { fork } from './fork';
import { DEMONS } from '../set1/demons';
import { SET2_DEMONS } from '../set2/demons';
import { SET5_DEMONS } from '../set5/demons';

const base = (id: string): CardDef => {
  const def = [...DEMONS, ...SET2_DEMONS, ...SET5_DEMONS].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 demons fork a base card '${id}' that no source list provides`);
  return def;
};

/**
 * Season 1 demons: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's
 * planner board (2026-12-21). APPEND only.
 */
export const SEASON1_DEMONS_FORKS: readonly CardDef[] = [
  // BOB BLART: eats the HIGHEST-Health Shop minion (its buy stats, Shop buffs included; a tie takes the right-most of the
  // tied) instead of the right-most. Same factory, `pick: 'highestHealth'`; Rune of Blart still rides it.
  fork(base('dm_gourmand'), {
    effects: [{ on: 'endOfTurn', do: 'consumeShopRightmost', params: { times: 1, pick: 'highestHealth' } }],
    text: '**End of Turn:** **Consume** the **highest-Health** minion in the Shop.',
    goldenText: '**End of Turn:** **Consume** the **highest-Health** minion in the Shop and gain **double** its stats.',
  }),
  // BROOD MATRON: 3/3 -> 3/4.
  fork(base('brood'), { health: 4 }),
  // CONTRACT BUTCHER: Tier 3 -> 2, the Shop buff +2/+2 -> +2/+3.
  fork(base('dm_butcher'), {
    tier: 2,
    effects: [{ on: 'onPlay', do: 'buffShopPermanent', params: { attack: 2, health: 3 } }],
    text: '**Shout:** give minions in the Shop **+2/+3**.',
    goldenText: '**Shout:** give minions in the Shop **+4/+6**.',
  }),
  // DEMON HORSE: the Rally's Shop buff +4/+4 -> +3/+3. Also a Beast (owner planner 2026-12-23).
  fork(base('dm_hungerling'), {
    tribe2: 'beast',
    effects: [{ on: 'onAttack', do: 'rallyBuffShopPermanent', params: { attack: 3, health: 3 } }],
    text: '**Rally:** give minions in the Shop **+3/+3**.',
    goldenText: '**Rally:** give minions in the Shop **+6/+6**.',
  }),
  // MOSHMELLOWS: play 5 Demons -> SUMMON 6 Demons (the `summon` goal: every Shop arrival, played or summoned, and every
  // combat summon), the reward +7/+5 -> +7/+7.
  fork(base('dm_moshmellows'), {
    quest: { goal: { kind: 'summon', count: 6, tribe: 'demon' }, reward: { kind: 'shopBuff', attack: 7, health: 7 } },
    text: '**Quest:** summon **6 Demons**. **Reward:** give minions in the Shop **+7/+7**.',
    goldenText: '**Quest:** summon **6 Demons**. **Reward:** give minions in the Shop **+14/+14**.',
  }),
  // ENIGMA: +4/+5 -> +3/+4 for this turn.
  fork(base('dm_jumbo'), {
    effects: [{ on: 'onConsume', do: 'onConsumeBuffShop', params: { attack: 3, health: 4 } }],
    text: 'When you **Consume** a minion, give minions in the Shop **+3/+4** for this turn.',
    goldenText: 'When you **Consume** a minion, give minions in the Shop **+6/+8** for this turn.',
  }),
  // SPARKY: 5/6 -> 5/7. The Quest and its Pit Lord evolve are unchanged.
  fork(base('dm_sparky'), { health: 7 }),
];

export const SEASON1_DEMONS_NEW: readonly CardDef[] = [
  {
    // JORGE: Errand Fiend's Rally body (`rallySummonImpBuffImps`) with a split enchant. Both phases (a Shop Rally too).
    // Gilded: two Imps and +2/+4.
    id: 's6_dm_jorge',
    name: 'Jorge',
    tribe: 'demon',
    tier: 2,
    attack: 3,
    health: 3,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallySummonImpBuffImps', params: { attack: 1, health: 2 } }],
    text: '**Rally:** summon an **Imp** and give your **Imps +1/+2** this game.',
    goldenText: '**Rally:** summon **2 Imps** and give your **Imps +2/+4** this game.',
  },
  {
    // VOXUS (Demon/Dragon): Rally casts a real Quick Study (the run's spell power), the Flamebeat Drake body. Named spell:
    // its hover shows the live value. Gilded: two casts.
    id: 's6_dm_voxus',
    name: 'Voxus',
    tribe: 'demon',
    tribe2: 'dragon',
    tier: 6,
    attack: 9,
    health: 9,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyCastNamedSpell', params: { spellId: 'quickstudy' } }],
    text: '**Rally:** cast **Quick Study**.',
    goldenText: '**Rally:** cast **Quick Study** twice.',
  },
  {
    // ISAAC: a swing aimed at it summons an Imp with Decoy first, and that Imp takes the swing (R-DECOY-01: if it dies,
    // the attacker then hits Isaac too). A marker the attack resolver reads. Gilded: two Imps.
    id: 's6_dm_isaac',
    name: 'Isaac',
    tribe: 'demon',
    tier: 6,
    attack: 4,
    health: 9,
    keywords: [],
    effects: [{ on: 'passive', do: 'whenAttackedSummonDecoy', params: { tokenId: 'impscrap', count: 1 } }],
    text: 'When this is attacked, summon an **Imp** with **Decoy**.',
    goldenText: 'When this is attacked, summon **2 Imps** with **Decoy**.',
  },
  {
    // LIVAPOOL: Trickster's Echo body on its MAX Health, to two DIFFERENT friends (`distinct`). Both phases. Gilded: four.
    id: 's6_dm_livapool',
    name: 'Livapool',
    tribe: 'demon',
    tier: 4,
    attack: 2,
    health: 8,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleGiveHealth', params: { count: 2, distinct: true } }],
    text: "**Echo:** give this minion's maximum **Health** to **2** friendly minions.",
    goldenText: "**Echo:** give this minion's maximum **Health** to **4** friendly minions.",
  },
  {
    // ANGIE: every landed hit on a friendly minion (Angie included, Shop or combat) enchants your Imps run-wide.
    id: 's6_dm_angie',
    name: 'Angie',
    tribe: 'demon',
    tier: 6,
    attack: 6,
    health: 14,
    keywords: [],
    effects: [{ on: 'onDamaged', do: 'onFriendlyDamagedBuffImps', params: { attack: 3, health: 4 } }],
    text: 'When a friendly minion takes damage, give your **Imps +3/+4** this game.',
    goldenText: 'When a friendly minion takes damage, give your **Imps +6/+8** this game.',
  },
  {
    // GUEL-RIDER: Avenge (3) puts a Staff of Guel in hand (Arcane Weaver's body). Gilded: two.
    id: 's6_dm_guelrider',
    name: 'Guel-rider',
    tribe: 'demon',
    tier: 5,
    attack: 2,
    health: 13,
    keywords: [],
    effects: [{ on: 'avenge', do: 'avengeGrantSpell', params: { count: 3, cardId: 'staffofguel' } }],
    text: '**Avenge (3):** get a **Staff of Guel**.',
    goldenText: '**Avenge (3):** get **2 Staves of Guel**.',
  },
  {
    // STANLEY: Malphas's Echo half at +2/+2 (permanent Shop buff, both phases). Gilded: +4/+4.
    id: 's6_dm_stanley',
    name: 'Stanley',
    tribe: 'demon',
    tier: 2,
    attack: 4, // owner planner 2026-12-23 (was 3)
    health: 2,
    keywords: ['T'], // owner planner 2026-12-23
    effects: [{ on: 'onDeath', do: 'deathrattleBuffShopPermanent', params: { attack: 2, health: 2 } }],
    text: '**Taunt.** **Echo:** give minions in the Shop **+2/+2**.',
    goldenText: '**Taunt.** **Echo:** give minions in the Shop **+4/+4**.',
  },
];
