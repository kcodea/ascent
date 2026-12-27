import { describe, expect, it } from 'vitest';
import { createRun, reduce, type RunState } from '@game/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { StoryLog, storyLog } from './StoryLog';

/** R-HERO-STORY-LOG-01 */
const picked = (): RunState => { const r = createRun(7, 'tobin'); return reduce(r, { type: 'buyQuest', index: 0 }); };
describe("the Storyteller's power tells the adventure", () => {
  it('nothing before the pick, or for another hero', () => {
    expect(storyLog(createRun(7, 'tobin'))).toBeUndefined(); expect(storyLog(createRun(7, 'nexus'))).toBeUndefined();
  });
  it('his Quest with its count, then a tick once he is the legend', () => {
    const r = picked();
    expect(storyLog(r)).toMatchObject({ done: false, count: expect.stringMatching(/^0\/\d+$/) as string });
    const grown = reduce(r, { type: 'devFableQuest' });
    expect(storyLog(grown)!.done).toBe(true); expect(storyLog(grown)!.count).toBeUndefined();
    expect(renderToStaticMarkup(<StoryLog log={storyLog(grown)!} />)).toContain('\u2713');
  });
  it('gone with Fable, and no count in a fight', () => {
    const r = picked();
    expect(storyLog({ ...r, board: [], hand: [] })).toBeUndefined();
    expect(storyLog({ ...r, phase: 'combat' })!.count).toBeUndefined();
  });
});
