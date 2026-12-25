/** PIP (Tobin's minion): the card prints the Quest its copy rolled, for every goal and reward its pool holds. */
import { describe, expect, it } from 'vitest';
import { HERO_MINIONS } from '@game/content';
import type { MinionQuestDef, MinionQuestGoal } from '@game/core';
import { rolledQuestText, stepProgress } from './cardText';
import { instView } from './instView';

const pool = HERO_MINIONS.find((c) => c.id === 'pip')!.questPool!;
const goals: MinionQuestGoal[] = pool.goals.map((g) => (g.kind === 'play' && g.ownType ? { kind: 'play', count: g.count, tribe: 'dragon' } : g));

describe('Pip prints its rolled Quest', () => {
  it('every goal and reward in the pool has words, plain and Gilded, in the house style', () => {
    for (const goal of goals) for (const reward of pool.rewards) for (const golden of [false, true]) {
      const t = rolledQuestText({ goal, reward }, golden);
      expect(t).toMatch(/^\*\*Quest:\*\* \S.+\. \*\*Reward:\*\* \S.+\.$/);
      expect(t).not.toMatch(/—|--|undefined|Oath|climb/);
    }
    expect(new Set(goals.flatMap((goal) => pool.rewards.map((reward) => rolledQuestText({ goal, reward }, false)))).size).toBe(25);
  });
  it('Gilded doubles the reward, never the goal', () => {
    const q: MinionQuestDef = { goal: { kind: 'goldSpent', count: 12 }, reward: { kind: 'gold', amount: 3 } };
    expect(rolledQuestText(q, false)).toBe('**Quest:** spend **12 Gold**. **Reward:** gain **3 Gold**.');
    expect(rolledQuestText(q, true)).toBe('**Quest:** spend **12 Gold**. **Reward:** gain **6 Gold**.');
  });
  it('the card view and its counter read the rolled Quest; a complete one says a new one is coming', () => {
    const q: MinionQuestDef = { goal: { kind: 'goldSpent', count: 12 }, reward: { kind: 'gold', amount: 3 } };
    const v = instView({ uid: 'p', cardId: 'pip', attack: 1, health: 1, minionQuestRolled: q, minionQuestProgress: 7 } as never);
    expect(v.text).toContain('spend **12 Gold**');
    expect(stepProgress('pip', { minionQuestRolled: q, minionQuestProgress: 7 } as never)).toMatchObject({ total: 12 });
    const done = instView({ uid: 'p', cardId: 'pip', attack: 1, health: 1, minionQuestRolled: q, minionQuestProgress: 12, minionQuestDone: true } as never);
    expect(done.text).toBe('**Quest:** complete. A new one starts next turn.');
  });
});
