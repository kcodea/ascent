import type { CardDef } from '@game/core';
import { fork } from './fork';
import { UNDEAD } from '../set1/undead';
import { SET3_UNDEAD } from '../set3/undead';

const base = (id: string): CardDef => {
  const def = [...SET3_UNDEAD, ...UNDEAD].find((c) => c.id === id);
  if (!def) throw new Error(`Season 1 undead fork a base card '${id}' that no source list provides`);
  return def;
};

/**
 * Season 1 undead: forks of shipped cards (`fork()`, id `s6_<base>`) and the season's new cards. Spec: the owner's
 * planner board (2026-12-21). APPEND only.
 *
 * Mort's death count landed on 2026-12-22 and Revenant's evolve into Black Ice in a second pass.
 */
export const SEASON1_UNDEAD_FORKS: readonly CardDef[] = [
  // DEATHSWARMER: 0/3 -> 1/3.
  fork(base('deathswarmer'), { attack: 1 }),
  // RISING PUP: an Undead / Beast now.
  fork(base('u3_poochy'), { tribe2: 'beast' }),
  // SOULSMAN: Tier 3 2/5 -> Tier 4 3/7. Its "Gained X Gold" line follows the fork (`soulsmanText` compares the base id).
  fork(base('soulsman'), { tier: 4, attack: 3, health: 7 }),
  // DEATHSAYER: Tier 4 -> 3, 3/5 -> 3/4, and the Rally re-fires your left-most Shout only (`shoutOnly`: the Echo half is off).
  fork(base('deathsayer'), {
    tier: 3,
    health: 4,
    effects: [{ on: 'onAttack', do: 'rallyProcDeathrattle', params: { shoutOnly: true } }],
    text: '**Rally:** trigger your left-most **Shout**.',
    goldenText: '**Rally:** trigger your left-most **Shout** twice.',
  }),
  // EMS: Tier 4 -> 3, and its Deathfibrillator costs 2 (a Season 1 Equipment def, `s6_deathfibrillator`).
  fork(base('u3_ems'), {
    tier: 3,
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_deathfibrillator' } }],
    text: '**Equip Deathfibrillator (2):** give a target **Undead** **Rise**, then destroy it.',
    goldenText: '**Equip Deathfibrillator (1):** give a target **Undead** **Rise**, then destroy it. Can be used **twice** per turn.',
  }),
  // ROBINSON: 5/7 -> 5/6, and its Coffin Flop costs 2 (`s6_coffin_flop`).
  fork(base('u3_robinson'), {
    health: 6,
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 's6_coffin_flop' } }],
    text: '**Equip Coffin Flop (2):** **Discover** an **Undead** minion.',
    goldenText: '**Equip Coffin Flop (2):** **Discover** an **Undead** minion, twice.',
  }),
  // SQUATIMUS: the Overflow grant +3/+4 -> +4/+4 (Gilded +8/+8; +3/+3 until the owner's planner 2026-12-28). Its Overflow picture follows the fork (`overflowKind`).
  fork(base('u3_squatimus'), {
    effects: [{ on: 'summonOverflow', do: 'overflowBuffAllPermanent', params: { attack: 4, health: 4 } }],
    text: '**Overflow:** give your minions **+4/+4** permanently.',
    goldenText: '**Overflow:** give your minions **+8/+8** permanently.',
  }),
  // WARDEN RODRICK: renamed Keeper Rodrick, 4/7 -> 7/3 (owner planner 2026-12-28). A Gilded one summons ONE Gilded Spear Warden, not two plain (owner 2026-12-24).
  fork(base('u3_rodrick'), {
    name: 'Keeper Rodrick',
    attack: 7,
    health: 3,
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'knit', count: 1, fixed: true, goldenTokens: true } }],
    goldenText: '**Rise. Echo:** summon a **Gilded Spear Warden**.',
  }),
  // REVENANT: Tier 5 5/7 -> Tier 4 5/6, and its Rise watcher becomes an Evolve: summon 10 Undead in combat (the minion
  // Quest `summonCombat` counter, carried across fights) and it becomes Black Ice in place. A Gilded Revenant evolves
  // into a Gilded Black Ice (the evolve keeps the card's Gilded flag).
  fork(base('u3_revenant'), {
    tier: 4,
    health: 6,
    effects: [],
    quest: { goal: { kind: 'summonCombat', count: 10, tribe: 'undead' }, reward: { kind: 'evolve', into: 's6_u_blackice' } },
    text: 'When you summon **10 Undead** minions in combat, **Evolve** into **Black Ice**.',
    goldenText: 'When you summon **10 Undead** minions in combat, **Evolve** into a **Gilded Black Ice**.',
  }),
];

const SKELETON = 'u3_skeleton';

export const SEASON1_UNDEAD_NEW: readonly CardDef[] = [
  {
    // HUSK: Avenge (4) gets a random Undead (the side's pool at or below its tier) and remembers it for this fight; its
    // Echo summons that minion from hand (a copy at the card's hand stats, the card stays in hand: the Spirit hand-summon
    // path, the Rune of Undying Legion reading). Combat only: a Husk destroyed in the Shop got nothing this fight.
    // Gilded: two Undead, both summoned.
    id: 's6_u_husk',
    name: 'Husk',
    tribe: 'undead',
    tier: 6,
    attack: 7,
    health: 6,
    keywords: [],
    effects: [
      { on: 'avenge', do: 'avengeGrantTribeMinionHeld', params: { count: 4, tribe: 'undead' } },
      { on: 'onDeath', do: 'deathrattleSummonHeldFromHand' },
    ],
    text: '**Avenge (4):** get a random **Undead** minion. **Echo:** summon it from hand.',
    goldenText: '**Avenge (4):** get **2** random **Undead** minions. **Echo:** summon them from hand.',
  },
  {
    // GULAAG: Echo, your Undead Aura +2 Attack (the Deathswarmer channel: board, hand and future Undead), x2 in the Shop
    // phase (`shopTimes`, the Huntsman convention). Gilded: +4 (+8 in the Shop).
    id: 's6_u_gulaag',
    name: 'Gulaag',
    tribe: 'undead',
    tier: 4,
    attack: 4, // 1/1 -> 4/3 (owner planner 2026-12-28)
    health: 3,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleBuffUndeadAttack', params: { amount: 2, shopTimes: 2 } }],
    text: '**Echo:** give your **Undead Aura +2 Attack.** Gives **double** in the Shop.',
    goldenText: '**Echo:** give your **Undead Aura +4 Attack.** Gives **double** in the Shop.',
  },
  {
    // CORPORAL KRANE: Chimerus's Rally body on any minion (`tribe: ''`): its (maximum) Health to 2 DIFFERENT friendly
    // minions, never another Krane (R-TARGET-02, `excludeId`). Both phases. Gilded: the hand-out runs twice.
    id: 's6_u_krane',
    name: 'Corporal Krane',
    tribe: 'undead',
    tier: 6,
    attack: 5,
    health: 9,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyGiveHealthToDragons', params: { tribe: '', excludeId: 's6_u_krane' } }],
    text: "**Rally:** give this minion's **Health** to **2** different friendly minions.",
    goldenText: "**Rally:** give this minion's **Health** to **2** different friendly minions, **twice**.",
  },
  {
    // GALLOWS: Philippe's splash aimed at the highest-Health enemy (`pick`; a tie is the left-most). Its Attack, no
    // retaliation. Combat only by construction (the Shop has no enemies). Gilded: the 2 highest-Health enemies.
    id: 's6_u_gallows',
    name: 'Gallows',
    tribe: 'undead',
    tier: 5,
    attack: 7, // 9/6 -> 7/4 (owner planner 2026-12-28)
    health: 4,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyDamageRandomEnemy', params: { pick: 'highestHealth', goldenCount: 2 } }],
    text: "**Rally:** also deal this minion's damage to the highest-health enemy.",
    goldenText: "**Rally:** also deal this minion's damage to the **2** highest-health enemies.",
  },
  {
    // CHELSEA GRIN: a Quest minion. Play 5 Undead, then summon 3 Skeletons beside it (a new `summon` reward; a full board
    // Overflows). Resets at the next Start of Turn like every Quest. Gilded: 6 Skeletons (owner 2026-12-23).
    id: 's6_u_chelseagrin',
    name: 'Chelsea Grin',
    tribe: 'undead',
    tier: 1,
    attack: 1,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'play', count: 5, tribe: 'undead' }, reward: { kind: 'summon', cardId: SKELETON, count: 3 } },
    text: '**Quest:** play **5 Undead** minions. **Reward:** summon **3 Skeletons**.',
    goldenText: '**Quest:** play **5 Undead** minions. **Reward:** summon **6 Skeletons**.',
  },
  {
    // GIPSIE: Flo Rida's watcher with the whole board as the target (`buffAll`): another friendly Undead arriving (played
    // or summoned, Shop or combat) gives every friendly minion +4/+5 (+3/+4 until the owner's planner 2026-12-28). Permanent in
    // the Shop, for the fight in combat. Gilded: +8/+10.
    id: 's6_u_gipsie',
    name: 'Gipsie',
    tribe: 'undead',
    tier: 6,
    attack: 8,
    health: 11,
    keywords: [],
    effects: [{ on: 'onSummon', do: 'onSummonBuffTribeAll', params: { tribe: 'undead', buffAll: true, attack: 4, health: 5 } }],
    text: 'Whenever you summon an **Undead**, give your minions **+4/+5**.',
    goldenText: 'Whenever you summon an **Undead**, give your minions **+8/+10**.',
  },
  {
    // LOXLEY: Squatimus's Overflow body on your 2 highest-Health minions (`pick`, `pickCount`; one until the owner's planner
    // 2026-12-28; itself included; a tie is the left-most), permanently in both phases. Gilded: +20/+20.
    id: 's6_u_loxley',
    name: 'Loxley',
    tribe: 'undead',
    tier: 6,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [{ on: 'summonOverflow', do: 'overflowBuffAllPermanent', params: { attack: 10, health: 10, pick: 'highestHealth', pickCount: 2 } }],
    text: '**Overflow:** give your **2** highest-health minions **+10/+10** permanently.',
    goldenText: '**Overflow:** give your **2** highest-health minions **+20/+20** permanently.',
  },
  {
    // MORT: Echo, summon 2 Skeletons (both phases), 1 more for every 2 Morts that died this game, in any fight or Shop
    // phase (owner 2026-12-22). The count is a run-wide `cardBuffs` key that is no card's id, like Grim's. Gilded doubles.
    id: 's6_u_mort',
    name: 'Mort',
    tribe: 'undead',
    tier: 5,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [
      { on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: SKELETON, count: 2, deathTally: 's6_u_mort:died', deathsPer: 2 } },
      { on: 'passive', do: 'cardDeathScaler', params: { cardId: 's6_u_mort:died', attack: 1, health: 0 } },
    ],
    text: '**Echo:** summon **2 Skeletons**. Summons **1** more for every **2 Morts** that died this game.',
    goldenText: '**Echo:** summon **4 Skeletons**. Summons **2** more for every **2 Morts** that died this game.',
  },
  {
    // WASTER (T7): Flashover's mirror. A board Undead that gains Attack gains that much Health (a passive marker read at
    // both stat-gain chokepoints, `ctx.buff` and `addBuff`). One hop, guarded against Flashover both ways. Gilded: double.
    id: 's6_u_waster',
    name: 'Waster',
    tribe: 'undead',
    tier: 7,
    attack: 10,
    health: 6,
    keywords: [],
    effects: [{ on: 'passive', do: 'tribeAttackGainAlsoHealth', params: { tribe: 'undead' } }],
    text: 'Your **Undead** gain **Health** when they gain **Attack**.',
    goldenText: 'Your **Undead** gain **double** that in **Health** when they gain **Attack**.',
  },
  {
    // QUOTE: Rise, and Gravewarden's Start of Combat (a friendly Undead other than itself without Rise gains it). Both
    // phases. Gilded: two.
    id: 's6_u_quote',
    name: 'Quote',
    tribe: 'undead',
    tier: 5,
    attack: 5,
    health: 5,
    keywords: ['R'],
    effects: [{ on: 'startOfCombat', do: 'scGrantReborn', params: { tribe: 'undead' } }],
    text: '**Rise. Start of Combat:** give a friendly **Undead** **Rise**.',
    goldenText: '**Rise. Start of Combat:** give **two** friendly **Undead** **Rise**.',
  },
  {
    // BLACK ICE: Revenant's evolved form (a token, never drawn). Avenge (5) gains a Ward (`avengeGainWard`), and
    // `tauntWhileWarded` is a passive marker the combat sim reads on every Ward change: while this has a Ward it has
    // Taunt; when the Ward breaks that Taunt goes (a Taunt it had from anything else stays). Gilded: the same rule on a
    // 10/12 body (a Ward cannot be doubled, and the Avenge threshold is read off `params.count` in several places).
    id: 's6_u_blackice',
    name: 'Black Ice',
    tribe: 'undead',
    tier: 4,
    attack: 5,
    health: 6,
    keywords: [],
    token: true, // reached only through Revenant's Evolve
    effects: [
      { on: 'avenge', do: 'avengeGainWard', params: { count: 5 } },
      { on: 'passive', do: 'tauntWhileWarded' },
    ],
    text: '**Avenge (5):** gain **Ward**. This minion has **Taunt** while **Warded**.',
    goldenText: '**Avenge (5):** gain **Ward**. This minion has **Taunt** while **Warded**.',
  },
];
