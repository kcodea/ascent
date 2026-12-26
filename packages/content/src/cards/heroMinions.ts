import type { CardDef } from '@game/core';

/**
 * HERO MINIONS: a minion only a hero's power hands out. The TOKEN doctrine: resolvable by id, member of NO set, so no
 * Shop, Discover or random pool can offer one (`token`).
 */
export const HERO_MINIONS: readonly CardDef[] = [
  {
    // PIP (owner 2026-12-25): "He will start the game with a 1/1 neutral minion that randomly rolls quests and rewards.
    // Every time the quest resets it's a new one out of a smallish pool of quests." Tobin's minion. It can be sold, and
    // his hero power rerolls it for 1 Gold. The Quest itself lives on the COPY (`BoardCard.minionQuestRolled`), which is
    // also what the card prints (`rolledQuestText`); `quest` and `text` here are what a copy with nothing rolled shows.
    id: 'pip',
    name: 'Pip',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [],
    token: true,
    quest: { goal: { kind: 'play', count: 3 }, reward: { kind: 'discover' } },
    questPool: {
      goals: [
        { kind: 'play', count: 3 },
        { kind: 'play', count: 2, ownType: true }, // 2 minions of one of the game's types, rolled with the Quest
        { kind: 'sell', count: 3 },
        { kind: 'goldSpent', count: 12 },
        { kind: 'gainCard', count: 4 },
      ],
      rewards: [
        { kind: 'discover' },
        { kind: 'discoverSpell' },
        { kind: 'gold', amount: 3 },
        { kind: 'shopBuff', attack: 2, health: 2 },
        { kind: 'boardBuffImprove', attack: 1, health: 1, improve: 0 },
      ],
    },
    text: '**Quest:** random. **Reward:** random. Each new Quest is a different one.',
  },
];
