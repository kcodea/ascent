import type { MinionQuestGoal } from '@game/core';

/**
 * THE STORYTELLER'S ADVENTURES (owner 2026-12-26). Turn 1 offers 3 of these 9; the one picked is three Quests for Fable.
 * The first two pay the rewards below once each, the third makes him the legend. Data only: `sim/story.ts` pays them.
 */
export interface StoryAdventure {
  id: string;
  name: string;
  /** The first and second reward, plain and for a Gilded Fable (rewards double, goals never do). Fable's own +4/+4 and
   *  +8/+8 come on top (`STORY_GROWTH`). */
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

/** Fable's own stats with the first and second reward (a Gilded Fable gains twice as much). */
export const STORY_GROWTH = [4, 8] as const;

/** The three offers are always one of each. The length moves when each Quest is meant to finish, so it sets the counts:
 *  a Short adventure ends near round 7, a Normal one near 10, a Long one near 12 (measured on Season 1 ranked runs). */
export type StoryPace = 'quick' | 'normal' | 'long';
export const STORY_PACES: readonly StoryPace[] = ['quick', 'normal', 'long'];
export const STORY_PACE_NAME: Readonly<Record<StoryPace, string>> = { quick: 'Short', normal: 'Normal', long: 'Long' };

/** THE GOALS. `counts[quest][pace]`, quest 1-3 by quick / normal / long. Normal is the owner's workshop numbers; the others
 *  follow what the median Season 1 run does by the round that Quest should finish (hero workshop `needS`). No row = the
 *  goal is not offered for that Quest. No goal comes up twice in one adventure. */
type Row = readonly [number, number, number];
export const STORY_GOALS: readonly { id: string; counts: readonly [Row | null, Row | null, Row | null]; goal: (count: number, quest: 1 | 2 | 3) => MinionQuestGoal }[] = [
  { id: 'play', counts: [[1, 3, 4], [4, 6, 7], [7, 10, 14]], goal: (count) => ({ kind: 'play', count }) },
  { id: 'cast', counts: [[1, 2, 3], [2, 4, 5], [5, 7, 9]], goal: (count) => ({ kind: 'cast', count }) },
  { id: 'gold', counts: [[7, 12, 13], [12, 25, 26], [28, 37, 51]], goal: (count) => ({ kind: 'goldSpent', count }) },
  { id: 'sell', counts: [[1, 2, 3], [1, 4, 5], [2, 6, 8]], goal: (count) => ({ kind: 'sell', count }) },
  { id: 'refresh', counts: [[1, 3, 4], [3, 6, 7], [5, 9, 18]], goal: (count) => ({ kind: 'refresh', count }) },
  { id: 'attack', counts: [[2, 5, 6], [4, 9, 10], [10, 12, 16]], goal: (count) => ({ kind: 'attack', count }) },
  { id: 'die', counts: [[3, 5, 6], [4, 10, 11], [14, 15, 21]], goal: (count) => ({ kind: 'friendDeath', count }) },
  { id: 'tier', counts: [[2, 2, 3], [3, 4, 5], [5, 6, 6]], goal: (count) => ({ kind: 'shopTier', count }) },
  { id: 'high', counts: [[1, 2, 3], [1, 3, 4], [1, 4, 7]], goal: (count, quest) => ({ kind: 'playTier', count, minTier: quest + 1 }) },
  { id: 'types', counts: [[2, 3, 4], [3, 4, 5], [4, 5, 5]], goal: (count) => ({ kind: 'playTypes', count }) },
  { id: 'big', counts: [[4, 5, 8], [8, 15, 25], [20, 50, 100]], goal: (count) => ({ kind: 'haveAttack', count }) },
  { id: 'spree', counts: [[2, 3, 3], [3, 4, 4], [4, 5, 6]], goal: (count) => ({ kind: 'buyInTurn', count }) },
  { id: 'gild', counts: [null, null, [1, 1, 2]], goal: (count) => ({ kind: 'playGilded', count }) },
];
