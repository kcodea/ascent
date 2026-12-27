import type { MinionQuestGoal, Tribe } from '@game/core';

/**
 * THE STORYTELLER'S ADVENTURES (owner 2026-12-26). Turn 1 offers 3 of these 9; the one picked is three Quests for Fable.
 * The first two pay the rewards below once each, the third makes him the legend. Data only: `sim/story.ts` pays them.
 */
export interface StoryAdventure {
  id: string;
  name: string;
  /** The first and second reward, plain and for a Gilded Fable (rewards double, goals never do). Fable himself gains
   *  nothing from them (owner 2026-12-27). */
  r1: string; r1Gild: string;
  r2: string; r2Gild: string;
  /** What Fable becomes. */
  legend: string;
}
export const STORY_ADVENTURES: readonly StoryAdventure[] = [
  { id: 'dragon', name: "Dragon's Lair", legend: 'fable_dragonslayer',
    r1: '**Discover** a **Rally** minion', r1Gild: '**Discover 2** **Rally** minions',
    r2: 'give your highest-Attack minion **Flurry**', r2Gild: 'give your **2** highest-Attack minions **Flurry**' },
  { id: 'crown', name: 'Lost Crown', legend: 'fable_king',
    r1: '**Discover** a minion of your most common type', r1Gild: '**Discover 2** minions of your most common type',
    r2: 'get a plain copy of your highest-Tier minion', r2Gild: 'get **2** plain copies of your highest-Tier minion' },
  { id: 'crypt', name: 'Haunted Crypt', legend: 'fable_undying',
    r1: '**Discover** an **Echo** minion', r1Gild: '**Discover 2** **Echo** minions',
    r2: 'give your highest-Attack **Echo** minion **Rise**', r2Gild: 'give your **2** highest-Attack **Echo** minions **Rise**' },
  { id: 'tower', name: "Wizard's Tower", legend: 'fable_archmage',
    r1: '**Discover 2** spells', r1Gild: '**Discover 4** spells',
    r2: 'get **3** random Shop spells', r2Gild: 'get **6** random Shop spells' },
  { id: 'road', name: 'Merchant Road', legend: 'fable_merchantprince',
    r1: 'gain **4 Gold**', r1Gild: 'gain **8 Gold**',
    r2: 'get a **Triple Reward**', r2Gild: 'get **2 Triple Rewards**' },
  { id: 'song', name: 'Singing Mountain', legend: 'fable_bard',
    r1: '**Discover** a **Shout** minion', r1Gild: '**Discover 2** **Shout** minions',
    r2: "trigger your minions' **Shouts** twice", r2Gild: "trigger your minions' **Shouts** **4** times" },
  { id: 'banner', name: 'Fallen Banner', legend: 'fable_avenger',
    r1: '**Discover** an **Avenge** minion', r1Gild: '**Discover 2** **Avenge** minions',
    r2: 'give your **2** lowest-Attack minions **+6/+6** and **Taunt**', r2Gild: 'give your **2** lowest-Attack minions **+12/+12** and **Taunt**' },
  { id: 'forge', name: 'Sunken Forge', legend: 'fable_inventor',
    r1: '**Discover** an **Equip** minion', r1Gild: '**Discover 2** **Equip** minions',
    r2: '**Discover** a Gilded **Equip** minion', r2Gild: '**Discover 2** Gilded **Equip** minions' },
  { id: 'legion', name: 'Lost Legion', legend: 'fable_warlord',
    r1: '**Discover** an **Echo** minion that summons', r1Gild: '**Discover 2** **Echo** minions that summon',
    r2: 'give your minions **+1/+1** for every **3** minions you played this game', r2Gild: 'give your minions **+2/+2** for every **3** minions you played this game' },
];
export const STORY_ADVENTURE_INDEX: Readonly<Record<string, StoryAdventure>> = Object.fromEntries(STORY_ADVENTURES.map((a) => [a.id, a]));

/** THE GOALS. `counts` is Quest 1, 2, 3 (the owner's workshop numbers: an adventure ends near round 10). Every adventure rolls from
 *  the same numbers: there are no Short or Long ones (owner 2026-12-27: "I don't like that mechanic at all"). `null` = the goal is not
 *  offered for that Quest. The nine goals of one offer are all different. Several follow Hearthstone's Battlegrounds Quests (owner 2026-12-27:
 *  "I just want it to random roll objectives and player will determine which they think is best"). `types` = the two types this one rolled. */
export const STORY_GOALS: readonly { id: string; counts: readonly [number | null, number | null, number | null]; goal: (count: number, quest: 1 | 2 | 3, types: [Tribe, Tribe]) => MinionQuestGoal }[] = [
  { id: 'play', counts: [3, 6, 10], goal: (count) => ({ kind: 'play', count }) },
  { id: 'cast', counts: [2, 4, 7], goal: (count) => ({ kind: 'cast', count }) },
  { id: 'gold', counts: [12, 25, 37], goal: (count) => ({ kind: 'goldSpent', count }) },
  { id: 'sell', counts: [2, 4, 6], goal: (count) => ({ kind: 'sell', count }) },
  { id: 'refresh', counts: [3, 6, 9], goal: (count) => ({ kind: 'refresh', count }) },
  { id: 'attack', counts: [5, 9, 12], goal: (count) => ({ kind: 'attack', count }) },
  { id: 'die', counts: [5, 10, 15], goal: (count) => ({ kind: 'friendDeath', count }) },
  { id: 'tier', counts: [2, 4, 6], goal: (count) => ({ kind: 'shopTier', count }) },
  { id: 'high', counts: [2, 3, 4], goal: (count, quest) => ({ kind: 'playTier', count, minTier: quest + 1 }) },
  { id: 'types', counts: [3, 4, 5], goal: (count) => ({ kind: 'playTypes', count }) },
  { id: 'big', counts: [5, 15, 50], goal: (count) => ({ kind: 'haveAttack', count }) },
  { id: 'spree', counts: [3, 4, 5], goal: (count) => ({ kind: 'buyInTurn', count }) },
  { id: 'gild', counts: [null, null, 1], goal: (count) => ({ kind: 'playGilded', count }) },
  { id: 'buy', counts: [3, 6, 10], goal: (count) => ({ kind: 'buyMinion', count }) },
  { id: 'either', counts: [2, 4, 6], goal: (count, _quest, tribes) => ({ kind: 'playEither', count, tribes }) },
  { id: 'shouts', counts: [1, 2, 4], goal: (count) => ({ kind: 'playShout', count }) },
  { id: 'echoes', counts: [1, 2, 4], goal: (count) => ({ kind: 'playEcho', count }) },
  { id: 'shout', counts: [2, 4, 8], goal: (count) => ({ kind: 'shout', count }) },
  { id: 'echo', counts: [2, 5, 9], goal: (count) => ({ kind: 'echo', count }) },
  { id: 'rally', counts: [2, 5, 10], goal: (count) => ({ kind: 'rally', count }) },
  { id: 'summon', counts: [4, 9, 16], goal: (count) => ({ kind: 'summon', count }) },
  { id: 'enemy', counts: [5, 10, 15], goal: (count) => ({ kind: 'enemyDeath', count }) },
  { id: 'hand', counts: [5, 10, 18], goal: (count) => ({ kind: 'gainCard', count }) },
  { id: 'buff', counts: [2, 5, 9], goal: (count) => ({ kind: 'buffed', count }) },
  { id: 'unspent', counts: [1, 2, 3], goal: (count) => ({ kind: 'unspent', count }) },
  { id: 'full', counts: [null, 2, 3], goal: (count) => ({ kind: 'fullBoard', count }) },
  { id: 'tough', counts: [5, 15, 50], goal: (count) => ({ kind: 'haveHealth', count }) },
  { id: 'team', counts: [12, 60, 250], goal: (count) => ({ kind: 'teamAttack', count }) },
  { id: 'same', counts: [2, 4, 6], goal: (count) => ({ kind: 'sameType', count }) },
  { id: 'damage', counts: [6, 15, 40], goal: (count) => ({ kind: 'damageDealt', count }) },
];
