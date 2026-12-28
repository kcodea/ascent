import type { MinionQuestGoal, Tribe } from '@game/core';

/**
 * THE STORYTELLER'S ADVENTURES (owner 2026-12-26). Turn 1 offers 3 of these; the one picked is Fable's one Quest, and finishing it Evolves him into
 * its legend (owner 2026-12-27: "no more steps, just 1 quest like how other quest/evolve minions work"). Data only: rules in `sim/story.ts`.
 */
export interface StoryAdventure { id: string; name: string; /** What Fable becomes. */ legend: string }
export const STORY_ADVENTURES: readonly StoryAdventure[] = [
  { id: 'dragon', name: "Dragon's Lair", legend: 'fable_dragonslayer' },
  { id: 'crown', name: 'Lost Crown', legend: 'fable_king' },
  { id: 'crypt', name: 'Haunted Crypt', legend: 'fable_undying' },
  { id: 'tower', name: "Wizard's Tower", legend: 'fable_archmage' },
  { id: 'road', name: 'Merchant Road', legend: 'fable_merchantprince' },
  { id: 'song', name: 'Singing Mountain', legend: 'fable_bard' },
  { id: 'banner', name: 'Fallen Banner', legend: 'fable_avenger' },
  { id: 'forge', name: 'Sunken Forge', legend: 'fable_inventor' },
  { id: 'legion', name: 'Lost Legion', legend: 'fable_warlord' },
  { id: 'mine', name: 'Glittering Mine', legend: 'fable_gembaron' },
  { id: 'tavern', name: 'Rowdy Tavern', legend: 'fable_innkeeper' },
  { id: 'pit', name: 'Bottomless Pit', legend: 'fable_worldeater' },
];
export const STORY_ADVENTURE_INDEX: Readonly<Record<string, StoryAdventure>> = Object.fromEntries(STORY_ADVENTURES.map((a) => [a.id, a]));

/** THE GOALS. Each count is set so that about half of all players have done it by the end of turn 9, whatever the goal is (owner 2026-12-27: they were
 *  "uneven"), from 416 real games of the weeks before. `buff` and `damage` allow for Fable's own growth. Every adventure rolls from all of them at
 *  random, and the three of one offer are different (owner 2026-12-27: "I just want it to random roll objectives and player will determine which they
 *  think is best"). Several follow Hearthstone's Battlegrounds Quests. `types` = the two types this one rolled. */
export const STORY_GOALS: readonly { id: string; count: number; goal: (count: number, types: [Tribe, Tribe]) => MinionQuestGoal }[] = [
  { id: 'play', count: 20, goal: (count) => ({ kind: 'play', count }) },
  { id: 'cast', count: 10, goal: (count) => ({ kind: 'cast', count }) },
  { id: 'gold', count: 75, goal: (count) => ({ kind: 'goldSpent', count }) },
  { id: 'sell', count: 8, goal: (count) => ({ kind: 'sell', count }) },
  { id: 'refresh', count: 8, goal: (count) => ({ kind: 'refresh', count }) },
  { id: 'attack', count: 40, goal: (count) => ({ kind: 'attack', count }) },
  { id: 'die', count: 32, goal: (count) => ({ kind: 'friendDeath', count }) },
  { id: 'tier', count: 5, goal: (count) => ({ kind: 'shopTier', count }) },
  { id: 'high', count: 4, goal: (count) => ({ kind: 'playTier', count, minTier: 4 }) },
  { id: 'types', count: 5, goal: (count) => ({ kind: 'playTypes', count }) },
  { id: 'big', count: 50, goal: (count) => ({ kind: 'haveAttack', count }) },
  { id: 'spree', count: 6, goal: (count) => ({ kind: 'buyInTurn', count }) },
  { id: 'gild', count: 1, goal: (count) => ({ kind: 'playGilded', count }) },
  { id: 'buy', count: 14, goal: (count) => ({ kind: 'buyMinion', count }) },
  { id: 'either', count: 6, goal: (count, tribes) => ({ kind: 'playEither', count, tribes }) },
  { id: 'shouts', count: 5, goal: (count) => ({ kind: 'playShout', count }) },
  { id: 'echoes', count: 4, goal: (count) => ({ kind: 'playEcho', count }) },
  { id: 'shout', count: 6, goal: (count) => ({ kind: 'shout', count }) },
  { id: 'echo', count: 10, goal: (count) => ({ kind: 'echo', count }) },
  { id: 'rally', count: 6, goal: (count) => ({ kind: 'rally', count }) },
  { id: 'summon', count: 12, goal: (count) => ({ kind: 'summon', count }) },
  { id: 'enemy', count: 60, goal: (count) => ({ kind: 'enemyDeath', count }) },
  { id: 'hand', count: 32, goal: (count) => ({ kind: 'gainCard', count }) },
  { id: 'buff', count: 20, goal: (count) => ({ kind: 'buffed', count }) },
  { id: 'unspent', count: 7, goal: (count) => ({ kind: 'unspent', count }) },
  { id: 'full', count: 4, goal: (count) => ({ kind: 'fullBoard', count }) },
  { id: 'tough', count: 50, goal: (count) => ({ kind: 'haveHealth', count }) },
  { id: 'team', count: 180, goal: (count) => ({ kind: 'teamAttack', count }) },
  { id: 'same', count: 6, goal: (count) => ({ kind: 'sameType', count }) },
  { id: 'damage', count: 45, goal: (count) => ({ kind: 'damageDealt', count }) },
];
