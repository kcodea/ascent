import { describe, it, expect } from 'vitest';
import { playOut } from './botsTestKit';
import { DIFFICULTY_IDS } from './difficulties';
import { releaseAll, liveHandleCount } from './transition';

describe('the bot completes runs', () => {
  it.each(DIFFICULTY_IDS)('%s finishes without stalling or proposing an illegal action', (difficulty) => {
    const { run, stuck } = playOut(7, difficulty);
    expect(stuck, `proposed ${JSON.stringify(stuck)} which the reducer refused`).toBeNull();
    expect(['gameover', 'victory'], 'the run never terminated').toContain(run.phase);
  });

  it('actually builds a board rather than hoarding', () => {
    // The first version bought cards and never played them: the waste penalty was inverted, so GAINING gold
    // scored as a loss and casting anything looked bad. Every run finished; the board was simply always empty.
    for (const difficulty of DIFFICULTY_IDS) {
      const { run } = playOut(7, difficulty);
      expect(run.board.length, `${difficulty} finished with an empty board`).toBeGreaterThan(0);
    }
  });

  it('releases every planning handle — no leak across a whole run', () => {
    releaseAll();
    playOut(9, 'normal', 400);
    expect(liveHandleCount(), 'planning states leaked out of the decision loop').toBe(0);
  });
});
