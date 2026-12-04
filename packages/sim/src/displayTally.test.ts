import { describe, expect, it } from 'vitest';
import { createRun, type RunState } from './state';
import { reduce } from './reducer';

const run = (over: Partial<RunState> = {}): RunState => ({ ...createRun(7, 'warden', 'ascent'), phase: 'recruit', embers: 50, ...over });

describe('the run tally (R-SPECTATE-GAMESOFAR-01)', () => {
  it('counts accepted Refreshes, Shop minion buys, sales and the round each Tier was reached; refusals count nothing', () => {
    let s = run();
    expect(s.tally).toBeUndefined();
    s = reduce(s, { type: 'roll' });
    s = reduce(s, { type: 'roll' });
    expect(s.tally?.rolls).toBe(2);
    const offer = s.shop.find((c) => !s.spell || c.uid !== s.spell.uid)!;
    s = reduce(s, { type: 'buy', uid: offer.uid });
    expect(s.tally?.bought).toBe(1);
    const inHand = s.hand[s.hand.length - 1]!;
    s = reduce(s, { type: 'sell', uid: inHand.uid });
    expect(s.tally?.sold).toBe(1);
    const tier = s.tier;
    s = reduce(s, { type: 'upgrade' });
    expect(s.tier).toBe(tier + 1);
    expect(s.tally?.tierWave?.[tier + 1]).toBe(s.wave);
    // A refused action (no Gold) is the same state back: nothing moves.
    const broke = { ...s, embers: 0, freeRolls: 0 };
    expect(reduce(broke, { type: 'roll' }).tally).toEqual(s.tally);
  });

  it('a Shop spell bought is not a minion bought', () => {
    let s = run();
    if (!s.spell) return;
    s = reduce(s, { type: 'buy', uid: s.spell.uid });
    expect(s.tally?.bought ?? 0).toBe(0);
  });

  it('is deterministic: the same actions give the same tally', () => {
    const go = (): RunState => {
      let s = run();
      s = reduce(s, { type: 'roll' });
      s = reduce(s, { type: 'buy', uid: s.shop[0]!.uid });
      s = reduce(s, { type: 'upgrade' });
      return s;
    };
    expect(go().tally).toEqual(go().tally);
  });
});
