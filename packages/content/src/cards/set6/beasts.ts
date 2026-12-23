import type { CardDef } from '@game/core';
import { fork } from './fork';
import { BEASTS } from '../set1/beasts';
import { SET2_BEASTS, SET2_BEASTS_LATE } from '../set2/beasts';
import { SET5_BEASTS } from '../set5/beasts';

const base = (id: string): CardDef => {
  const def = [...SET5_BEASTS, ...BEASTS, ...SET2_BEASTS, ...SET2_BEASTS_LATE].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 beasts fork a base card '${id}' that no source list provides`);
  return def;
};

/** Season 1 Grim's kill tally: the run-wide `cardBuffs` key its `cardDeathScaler` marker feeds (+3/+3 per Grim that
 *  dies, either phase) and its Echo reads (`grimKillBonus`). Not a card id, so no body ever wears it as stats. */
export const S6_GRIM_KILL_TALLY = 's6_grim:killed';

/**
 * Season 1 beasts: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's
 * planner board (2026-12-21). APPEND only.
 */
export const SEASON1_BEASTS_FORKS: readonly CardDef[] = [
  // UMBRA: the Culling Knife's heir is your LEFT-MOST Beast, not a random one. Its own Equipment, `s6_culling_knife`
  // (equipment.ts), so the shipped Umbra keeps its random heir.
  fork(base('b2_packelder'), {
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_culling_knife' } }],
    text: '**Equip Culling Knife (2):** destroy a friendly non-**Beast** and give its stats to your left-most **Beast**.',
    goldenText: '**Equip Culling Knife (2):** destroy a friendly non-**Beast** and give **double** its stats to your left-most **Beast**.',
  }),
  // SILVERBACK: 8 Rallies -> 5. Same Kong evolve.
  fork(base('b2_silverback'), {
    quest: { goal: { kind: 'rally', count: 5 }, reward: { kind: 'evolve', into: 'b2_kong' } },
    text: 'When you trigger **5 Rallies**, **Evolve** into **Kong**.',
    goldenText: 'When you trigger **5 Rallies**, **Evolve** into **Kong**.',
  }),
  // BLOODMOON: after a friendly Beast attacks, 1 damage to ALL your minions, then +4/+4 to each (never lethal, the Set 4
  // `woundAll` step, so every hit wakes Xavier, Phil, Theo, Angie, Apua). Gilded repeats the step, the Hawg convention.
  fork(base('b2_bloodmoon'), {
    effects: [{ on: 'onAttack', do: 'afterTribeAttackWoundBuffAll', params: { attackerTribe: 'beast', damage: 1, attack: 4, health: 4 } }],
    text: 'After a friendly **Beast** attacks, deal **1** damage to your minions and give them **+4/+4**.',
    goldenText: 'After a friendly **Beast** attacks, deal **1** damage to your minions and give them **+4/+4**, twice.',
  }),
  // KENNELMASTER: +1 Attack improving by +1 -> +2 Attack, and "Improve this" improves it by its own +2. The live grant
  // prints through `summonBuffText` (the first "+N Attack"). Gilded doubles base and step, like the shipped card.
  fork(base('kennel'), {
    effects: [
      { on: 'onSummon', do: 'buffOnSummon', params: { tribe: 'beast', attack: 2, health: 0, stepAttack: 2, stepHealth: 0 } },
      { on: 'avenge', do: 'avengeImproveSummon', params: { count: 3 } },
    ],
    text: 'When you summon a **Beast**, give it **+2 Attack**. **Avenge (3):** Improve this.',
    goldenText: 'When you summon a **Beast**, give it **+4 Attack**. **Avenge (3):** Improve this.',
  }),
  // RUNIC BEETLE: the Flurry branch gives +3 Health instead of +3 Attack.
  fork(base('beetle'), {
    chooseOne: [
      { text: 'Give a friendly **Beast** **Rise** and **+2/+1**.', goldenText: 'Give a friendly **Beast** **Rise** and **+4/+2**.',
        effects: [
          { on: 'onPlay', do: 'battlecryGrantKeyword', params: { keywords: ['R'] } },
          { on: 'onPlay', do: 'battlecryBuffTarget', params: { attack: 2, health: 1 } },
        ] },
      { text: 'Give a friendly **Beast** **Flurry** and **+3 Health**.', goldenText: 'Give a friendly **Beast** **Flurry** and **+6 Health**.',
        effects: [
          { on: 'onPlay', do: 'battlecryGrantKeyword', params: { keywords: ['W'] } },
          { on: 'onPlay', do: 'battlecryBuffTarget', params: { attack: 0, health: 3 } },
        ] },
    ],
    text: '**Choose One:** give a friendly **Beast** **Rise** and **+2/+1**, or **Flurry** and **+3 Health**.',
    goldenText: '**Choose One:** give a friendly **Beast** **Rise** and **+4/+2**, or **Flurry** and **+6 Health**.',
  }),
  // DAWNCLAW: Tier 4 -> 3. Rune of Dawnclaw's id checks name the fork too (simulate.ts, recruit.ts).
  fork(base('b2_dawnclaw'), { tier: 3 }),
  // GRIM: Tier 4 -> 5, +6/+5 with Spell Power -> +3/+3 improving +3/+3 for every Grim killed this game. The tally is
  // `S6_GRIM_KILL_TALLY`, fed by the passive `cardDeathScaler` marker at every death (combat and Shop) and carried home
  // like Spear Warden's. The Echo reads it through `killTally` (a dying Grim never counts itself: it pays what it printed).
  // Gilded doubles the whole grant. The live value prints through `grimKillText` (cardText.ts).
  fork(base('grim'), {
    tier: 5,
    effects: [
      { on: 'onDeath', do: 'deathrattleBuffTribe', params: { tribe: 'beast', attack: 3, health: 3, killTally: S6_GRIM_KILL_TALLY } },
      { on: 'passive', do: 'cardDeathScaler', params: { cardId: S6_GRIM_KILL_TALLY, attack: 3, health: 3 } },
    ],
    text: '**Echo:** give all friendly and summoned **Beasts** **+3/+3**. Improves for every **Grim** killed this game.',
    goldenText: '**Echo:** give all friendly and summoned **Beasts** **+6/+6**. Improves for every **Grim** killed this game.',
  }),
];

export const SEASON1_BEASTS_NEW: readonly CardDef[] = [
  {
    // SPINETAIL (planner n_mxtuerjgfsr47, Beast/Demon): Shout, 1 damage to all your minions, then +1/+1 each. Never
    // lethal (the +1 Health heals the hit inside one `woundAll` step), so no Shop death. Every hit wakes the damage
    // watchers in both phases. Gilded repeats the step, the Hawg convention.
    id: 's6_b_spinetail',
    name: 'Spinetail',
    tribe: 'beast',
    tribe2: 'demon',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'shoutWoundBuffAll', params: { damage: 1, attack: 1, health: 1 } }],
    text: '**Shout:** deal **1** damage to all of your minions, then give them **+1/+1**.',
    goldenText: '**Shout:** deal **1** damage to all of your minions, then give them **+1/+1**, twice.',
  },
  {
    // XAVIER (planner n_mxrpmaqzfjw4j): every landed hit on a friendly Beast (Shop or combat), all friendly and summoned
    // Beasts +3/+2 (`buffAllOfTribe`: permanent in the Shop, this fight in combat). Gilded +6/+4.
    id: 's6_b_xavier',
    name: 'Xavier',
    tribe: 'beast',
    tier: 6,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [{ on: 'onDamaged', do: 'onTribeDamagedBuffAllTribe', params: { tribe: 'beast', attack: 2, health: 2 } }],
    text: 'When a friendly **Beast** takes damage, give all friendly and summoned **Beasts** **+2/+2**.',
    goldenText: 'When a friendly **Beast** takes damage, give all friendly and summoned **Beasts** **+4/+4**.',
  },
  {
    // GLOWHORN (planner n_mxrpoayyssrlf): a friendly Beast attacks (Glowhorn too; a Shop Rally counts), all friendly
    // and summoned Beasts +6 Attack. Gilded +12 Attack.
    id: 's6_b_glowhorn',
    name: 'Glowhorn',
    tribe: 'beast',
    tier: 6,
    attack: 9,
    health: 7,
    keywords: [],
    effects: [{ on: 'onAttack', do: 'onTribeAttackBuffAllTribe', params: { tribe: 'beast', attack: 6, health: 0 } }],
    text: 'When a friendly **Beast** attacks, give all friendly and summoned **Beasts** **+6 Attack**.',
    goldenText: 'When a friendly **Beast** attacks, give all friendly and summoned **Beasts** **+12 Attack**.',
  },
  {
    // PUPU (planner n_mxrpy9900993a): Equip Poop (1), a friendly Beast gains Taunt and Rise for the NEXT combat only
    // (`s6_poop`, equipment.ts). Gilded: 2 charges each turn.
    id: 's6_b_pupu',
    name: 'Pupu',
    tribe: 'beast',
    tier: 4,
    attack: 3, // owner planner 2026-12-23 (was 1)
    health: 4, // owner planner 2026-12-23 (was 1)
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_poop' } }],
    text: '**Equip Poop (1):** give a friendly **Beast** **Taunt** and **Rise** next combat.',
    goldenText: '**Equip Poop (1):** give a friendly **Beast** **Taunt** and **Rise** next combat. Can be used **twice** per turn.',
  },
  {
    // PHIL (planner n_mxrq3g7yfxdcv): every landed hit on a friendly Beast, THAT Beast +3/+3, landing before the hit's
    // death check (Backdraft's `onFriendlyDamagedBuffVictim`, R-BACKDRAFT-01), but a plain buff: permanent in the
    // Shop, this fight only in combat (`permanent: false`). Gilded +6/+6.
    id: 's6_b_phil',
    name: 'Phil',
    tribe: 'beast',
    tier: 4,
    attack: 1,
    health: 10,
    keywords: [],
    effects: [{ on: 'onDamaged', do: 'onFriendlyDamagedBuffVictim', params: { tribe: 'beast', attack: 3, health: 3, permanent: false } }],
    text: 'When a friendly **Beast** takes damage, give it **+3/+3**.',
    goldenText: 'When a friendly **Beast** takes damage, give it **+6/+6**.',
  },
  {
    // TWO-TUSK (planner n_mxrpjfw49ovvg): Isaac's marker (`whenAttackedSummonDecoy`) summoning the season's Grim
    // (`s6_grim`) with Decoy, which takes the swing. Its Echo and its death (the kill tally) are a real Grim's. Gilded: one GILDED Grim, not two
    // (owner planner note 2026-12-23).
    id: 's6_b_twotusk',
    name: 'Two-Tusk',
    tribe: 'beast',
    tier: 6,
    attack: 8,
    health: 12,
    keywords: [],
    effects: [{ on: 'passive', do: 'whenAttackedSummonDecoy', params: { tokenId: 's6_grim', count: 1, fixed: true, goldenTokens: true } }],
    text: 'When this is attacked, summon a **Grim** with **Decoy**.',
    goldenText: 'When this is attacked, summon a **Gilded Grim** with **Decoy**.',
  },
];
