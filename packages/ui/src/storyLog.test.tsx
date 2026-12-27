import { describe, expect, it } from 'vitest';
import { createRun, reduce, type RunState } from '@game/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { StoryLog, storyLog } from './StoryLog';

/** R-HERO-STORY-LOG-01 */
const picked = (): RunState => { const r = createRun(7, 'tobin'); return reduce(r, { type: 'buyQuest', index: 0 }); };
const on = (r: RunState, step: 1 | 2, done = false, progress = 0): RunState => {
  const s = structuredClone(r), f = [...s.board, ...s.hand].find((c) => c.cardId === 'pip')!;
  f.minionQuestRolled = { ...f.minionQuestRolled!, reward: { kind: 'story', adventure: s.story!.offers[0]!.adventure, step } };
  f.minionQuestDone = done || undefined; f.minionQuestProgress = progress;
  return s;
};
const states = (r: RunState): string[] => storyLog(r)!.rows.map((x) => x.state);
describe("the Storyteller's power tells the adventure", () => {
  it('nothing before the pick, or for another hero', () => {
    expect(storyLog(createRun(7, 'tobin'))).toBeUndefined(); expect(storyLog(createRun(7, 'nexus'))).toBeUndefined();
  });
  it('the Quest he is on, with its count, then what is done', () => {
    const r = picked();
    expect(states(r)).toEqual(['now', 'later', 'later']); expect(storyLog(r)!.rows[0]!.count).toMatch(/^0\/\d+$/);
    expect(states(on(r, 1, true))).toEqual(['done', 'later', 'later']);
    expect(states(on(r, 2, false, 1))).toEqual(['done', 'now', 'later']);
    expect(renderToStaticMarkup(<StoryLog log={storyLog(on(r, 2))!} />)).toContain('\u2713');
  });
  it('gone with Fable, and no count in a fight', () => {
    const r = picked();
    expect(storyLog({ ...r, board: [], hand: [] })).toBeUndefined();
    expect(storyLog({ ...r, phase: 'combat' })!.rows[0]!.count).toBeUndefined();
  });
});
