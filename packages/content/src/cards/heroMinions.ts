import type { CardDef } from '@game/core';

/** One of Fable's legends: he keeps his stats, so the printed 2/1 only shows on a copy made from nothing. */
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
    effects: [{ on: 'endOfTurn', do: 'endOfTurnBuff', params: { attack: 1, health: 1 } }], // until he Evolves (owner 2026-12-27)
    token: true,
    quest: { goal: { kind: 'play', count: 3 }, reward: { kind: 'evolve', into: 'fable_king' } },
    text: '**End of Turn:** gain **+1/+1**. Finish an adventure to **Evolve** into a legend.',
  },
  legend('dragonslayer', 'Dragonslayer', 'Whenever you cast a Shop spell, this gains **+5/+5**. Improves every **4** casts.', { tribe: 'dragon',
    effects: [ // the gain first, then the count: the 4th cast still pays the old amount, the 5th the improved one (Petah's order)
      { on: 'spellCast', do: 'spellCastGainImproving', params: { attack: 5, health: 5, improveEvery: 4, stepAttack: 5, stepHealth: 5 } },
      { on: 'spellCast', do: 'spellCastImproveSelf' },
    ],
  }),
  legend('king', 'King', 'Get a plain copy of the first minion you play each turn.', { tribe: 'spirit', effects: [{ on: 'passive', do: 'firstPlayCopy' }] }),
  legend('undying', 'Undying', 'Your **Echoes** trigger an extra time.', { tribe: 'undead', triggerMultiplier: { families: ['deathrattle'], extra: 1, stacks: true } }),
  legend('archmage', 'Archmage', '**Avenge (3):** your Shop spells gain **+2/+2**.', { tribe: 'celestial', effects: [{ on: 'avenge', do: 'avengeGrantSpellPower', params: { count: 3, attack: 2, health: 2 } }] }),
  legend('merchantprince', 'Merchant Prince', '**Start of Turn:** **Discover** a Tier **6** minion.', { effects: [{ on: 'startOfTurn', do: 'startOfTurnDiscover', params: { tier: 6 } }] }),
  legend('bard', 'Bard', '**Start of Combat:** trigger your minions\' **Shouts**.', { keywords: ['SC'], effects: [{ on: 'startOfCombat', do: 'scTriggerTribeShouts' }] }),
  legend('avenger', 'Avenger', '**Avenge (5):** bring back your highest-Attack minion that died this combat. It attacks immediately.', { effects: [{ on: 'avenge', do: 'avengeReturnStrongest', params: { count: 5 } }] }),
  legend('inventor', 'Inventor', '**Start of Turn:** **Discover** an **Equipment**. It is free this turn and can be used twice.', { effects: [{ on: 'startOfTurn', do: 'startOfTurnEquipment' }] }),
  legend('warlord', 'Warlord', 'When you summon a minion in combat, give it the stats of this minion.', { tribe: 'beast', effects: [{ on: 'onSummon', do: 'onSummonGiveOwnStats' }] }),
  legend('gembaron', 'Gem Baron', 'Whenever you cast a spell, cast a **Ruby** on this.', { tribe: 'kobold', effects: [{ on: 'spellCast', do: 'spellCastRubySelf', params: { includeRubies: true } }] }),
  legend('innkeeper', 'Innkeeper', 'Whenever you spend **4 Gold**, give your minions **+3/+4**.', { tribe: 'dwarf', effects: [{ on: 'goldSpent', do: 'goldSpentBuffTribeAttack', params: { every: 4, attack: 3, health: 4 } }] }),
  legend('worldeater', 'World Eater', 'When a minion **Consumes** a minion in the Shop, this minion gains the stats too.', { tribe: 'demon', effects: [{ on: 'onConsume', do: 'onConsumeGainStatsToo' }] }),
  {
    // THE CORE (Nexus, owner 2026-12-26): sold or destroyed, it is gone for good (owner 2026-12-28). Its Pulse, Shards and Awakenings live on the copy (`BoardCard.core`);
    // the text here is the base card, and every surface prints the live one (`coreText`). Rules: `sim/nexusCore.ts`.
    id: 'nexuscore',
    name: 'The Core',
    tribe: 'neutral',
    tier: 1,
    attack: 0,
    health: 3,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'corePulse' }],
    token: true,
    noGild: true,
    text: '**End of Turn:** give the minion to the left **+2** Attack and the minion to the right **+2** Health.',
    goldenText: '**End of Turn:** give the minion to the left **+2** Attack and the minion to the right **+2** Health.',
  },
];
