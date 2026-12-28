import { describe, it, expect } from 'vitest';
import { playOut } from './botsTestKit';
import { evaluate } from './evaluate';
import { toBotVisibleState } from './visibleState';

describe('the evaluator explains itself', () => {
  it('every component is normalized, so weights mean what they say', () => {
    const v = toBotVisibleState(playOut(13, 'normal', 200).run);
    const b = evaluate(v);
    for (const [k, value] of Object.entries(b)) {
      if (k === 'total') continue;
      expect(Number.isFinite(value), `${k} is not finite`).toBe(true);
      expect(value, `${k} escaped its normalized range`).toBeGreaterThanOrEqual(-1.001);
      expect(value, `${k} escaped its normalized range`).toBeLessThanOrEqual(1.501);
    }
  });

  it('a stronger board scores higher than a weaker one', () => {
    const base = playOut(13, 'normal', 200).run;
    const weak = toBotVisibleState({ ...base, board: base.board.slice(0, 1) });
    const strong = toBotVisibleState(base);
    expect(evaluate(strong).total).toBeGreaterThan(evaluate(weak).total);
  });

  it('gold you can spend is not treated as waste', () => {
    // The inverted-penalty bug: surplus above the cheapest offer was counted as wasted, so gaining gold scored
    // as a loss and the bot bought spells it would never cast.
    const base = playOut(13, 'normal', 200).run;
    const poor = toBotVisibleState({ ...base, embers: 0 });
    const rich = toBotVisibleState({ ...base, embers: 8 });
    expect(evaluate(rich).total, 'having gold scored worse than having none').toBeGreaterThan(evaluate(poor).total);
  });
});
