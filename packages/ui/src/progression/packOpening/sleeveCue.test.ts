import { describe, expect, it } from 'vitest';
import { SLEEVE_CUE, sleeveCueInto } from './sleeveCue';

/** R-PROG-PACK-50. */
describe('sleeveCue', () => {
  const at = (ms: number) => ({ ...sleeveCueInto({ dip: 0, arrow: 0 }, ms) });

  it('keeps the numbers the owner picked: a second of waiting, a 10 px dip', () => {
    expect(SLEEVE_CUE.waitMs).toBe(1000);
    expect(SLEEVE_CUE.dipPx).toBe(10);
  });

  it('is still for the wait, then dips and shows the arrow, again and again', () => {
    expect(at(0)).toEqual({ dip: 0, arrow: 0 });
    expect(at(1000)).toEqual({ dip: 0, arrow: 0 });
    expect(at(1400).dip).toBeGreaterThan(0.9);
    expect(at(1400).arrow).toBeGreaterThan(0.7);
    expect(at(1400 + SLEEVE_CUE.loopMs).dip).toBeCloseTo(at(1400).dip);
  });

  it('comes to rest at the end of every dip, so it never jumps', () => {
    expect(at(1000 + SLEEVE_CUE.loopMs - 1).dip).toBeCloseTo(0);
    expect(at(1000 + SLEEVE_CUE.loopMs - 1).arrow).toBeCloseTo(0);
  });
});
