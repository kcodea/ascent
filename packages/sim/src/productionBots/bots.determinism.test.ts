import { describe, it, expect } from 'vitest';
import { playOut } from './botsTestKit';

describe('determinism', () => {
  it('the same run and difficulty reproduce the same decisions', () => {
    const a = playOut(21, 'hard', 300);
    const b = playOut(21, 'hard', 300);
    expect(b.run.history).toEqual(a.run.history);
    expect(b.run.board.map((c) => c.cardId)).toEqual(a.run.board.map((c) => c.cardId));
    expect(b.steps).toBe(a.steps);
  });

  it('…including its blunders, which are seeded rather than random', () => {
    // Easy blunders 22% of the time. If those rolls came from `Math.random` the two runs above would diverge;
    // this pins that the weakness is reproducible, which is what makes a bot debuggable at all.
    const a = playOut(22, 'easy', 300);
    const b = playOut(22, 'easy', 300);
    expect(b.run.history).toEqual(a.run.history);
  });
});
