import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { makeRng, simulate, type BoardMinion } from '../index';

/** R-SHOP-STIR-02: a fight says when a minion buffs one Shop minion, as it already did for the whole Shop, so it can be shown. */
const hank = (golden = false): BoardMinion[] => [{ cardId: 'dm_hank', attack: 4, health: 1, sourceUid: 'H', keywords: ['T'], golden }];
const foe = (): BoardMinion[] => [{ cardId: 'sandbag', attack: 9, health: 60, sourceUid: 'W' }];
const told = (r: ReturnType<typeof simulate>) => r.events.flatMap((e) => (e.type === 'sc' && e.text.includes('Shop') ? [{ side: e.side, text: e.text }] : []));

describe('Right Hand Hank tells the fight who gets his Echo', () => {
  it('names one Shop minion and the amounts he really gives, on either side', () => {
    const mine = simulate(hank(), foe(), makeRng(3), CARD_INDEX), g = mine.playerRightmostSlotBuff!;
    expect(g.attack).toBeGreaterThan(0);
    expect(told(mine)).toEqual([{ side: 'player', text: `+${g.attack}/+${g.health} right-most Shop minion` }]);
    const theirs = simulate(foe(), hank(), makeRng(3), CARD_INDEX);
    expect(told(theirs)).toEqual([{ side: 'enemy', text: `+${g.attack}/+${g.health} right-most Shop minion` }]);
  });
  it('a golden one tells the doubled amounts, from his own place', () => {
    const r = simulate(hank(true), foe(), makeRng(3), CARD_INDEX), g = r.playerRightmostSlotBuff!;
    expect(told(r)[0]!.text).toBe(`+${g.attack}/+${g.health} right-most Shop minion`);
    const at = r.events.findIndex((e) => e.type === 'sc' && e.text.includes('Shop')), e = r.events[at]!;
    const dead = r.events.findIndex((x) => x.type === 'death' && e.type === 'sc' && x.target === e.source);
    expect(dead).toBeGreaterThanOrEqual(0);
    expect(at).toBeGreaterThan(dead);
  });
});
