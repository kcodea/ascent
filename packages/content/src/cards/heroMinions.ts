import type { CardDef } from '@game/core';

/** One of Fable's nine legends: he keeps his stats, so the printed 2/1 only shows on a copy made from nothing. */
const legend = (id: string, name: string, text: string, rest: Partial<CardDef>): CardDef =>
  ({ id: `fable_${id}`, name, tribe: 'neutral', tier: 6, attack: 2, health: 1, keywords: [], effects: [], token: true, text, ...rest });

/**
 * HERO MINIONS: a minion only a hero's power hands out. The TOKEN doctrine: resolvable by id, member of NO set, so no
 * Shop, Discover or random pool can offer one (`token`).
 */
export const HERO_MINIONS: readonly CardDef[] = [
  {
    // FABLE (owner 2026-12-26; id `pip` is his first name's). The Storyteller's minion. The adventure picked on turn 1 is
    // his one Quest, on the COPY (`BoardCard.minionQuestRolled`); this `quest` only marks him an Evolve minion (every
    // adventure rolls its own goal and form), and `text` is what a Fable with no adventure shows. Rules: `sim/story.ts`.
    id: 'pip',
    name: 'Fable',
    tribe: 'neutral',
    tier: 1,
    attack: 2,
    health: 1,
    keywords: [],
    effects: [],
    token: true,
    quest: { goal: { kind: 'play', count: 3 }, reward: { kind: 'evolve', into: 'fable_king' } },
    text: 'Finish an adventure to **Evolve** into a legend.',
  },
  legend('dragonslayer', 'Dragonslayer', '**Rally:** give your minions **+4/+4** permanently. Improves every **10** friendly attacks.', { tribe: 'dragon',
    keywords: ['RL'],
    effects: [
      { on: 'onAttack', do: 'rallyGiveAllPermanent', params: { attack: 4, health: 4 } },
      { on: 'passive', do: 'friendlyAttacksImprove', params: { every: 10, step: 4 } },
    ],
  }),
  legend('king', 'King', 'The first minion you play each turn: get a copy of it.', { effects: [{ on: 'passive', do: 'firstPlayCopy' }] }),
  legend('undying', 'Undying', 'Your **Echoes** trigger an extra time.', { tribe: 'undead', keywords: ['R'], triggerMultiplier: { families: ['deathrattle'], extra: 1, stacks: true } }),
  legend('archmage', 'Archmage', 'The first Shop spell you cast each turn casts **3** times.', { effects: [{ on: 'passive', do: 'firstShopSpellCasts', params: { casts: 3 } }] }),
  legend('merchantprince', 'Merchant Prince', '**Start of Turn:** **Discover** a Tier **6** minion.', { tribe: 'dwarf', effects: [{ on: 'startOfTurn', do: 'startOfTurnDiscover', params: { tier: 6 } }] }),
  legend('bard', 'Bard', '**Start of Combat:** trigger your minions\' **Shouts**.', { keywords: ['SC'], effects: [{ on: 'startOfCombat', do: 'scTriggerTribeShouts' }] }),
  legend('avenger', 'Avenger', '**Avenge (4):** bring back your highest-Attack minion that died this combat. It attacks immediately.', { effects: [{ on: 'avenge', do: 'avengeReturnStrongest', params: { count: 4 } }] }),
  legend('inventor', 'Inventor', '**Start of Turn:** **Discover** an **Equipment**. It is free this turn and can be used twice.', { tribe: 'dwarf', effects: [{ on: 'startOfTurn', do: 'startOfTurnEquipment' }] }),
  legend('warlord', 'Warlord', 'When you summon a minion in combat, give it the stats of this minion.', { effects: [{ on: 'onSummon', do: 'onSummonGiveOwnStats' }] }),
  {
    // THE CORE (Nexus, owner 2026-12-26): can't be sold. Its Pulse, Shards and Awakenings live on the copy (`BoardCard.core`);
    // the text here is the base card, and every surface prints the live one (`coreText`). Rules: `sim/core.ts`.
    id: 'nexuscore',
    name: 'The Core',
    tribe: 'neutral',
    tier: 1,
    attack: 0,
    health: 6,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'corePulse' }],
    token: true,
    noGild: true,
    text: '**End of Turn:** give the minion to the left **+1** Attack and the minion to the right **+1** Health. Improves every **2** turns. Can\'t be sold.',
  },
];
