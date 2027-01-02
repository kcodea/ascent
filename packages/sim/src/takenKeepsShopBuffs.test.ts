import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState, type ShopCard } from './state';
import { offerBuyStats } from './recruit';
import { reduce } from './reducer';

/**
 * A MINION TAKEN FROM THE SHOP IS THE MINION THE SHOP SHOWED, however it is taken (Mike 2027-01-01, R-SHOP-TAKE-BUFFS-01).
 *
 * One 0/4-style offer with +5/+5 of its own and a +4/+4 run-wide Shop bonus used to arrive whole only when bought:
 * Harlan's Buyout dropped every buff, Lasso dropped the run-wide half and the gild. Every free take now shares one
 * builder with Swap (`buildTakenBody`), and this compares each with a buy of the same offer.
 */
const offer = (over: Partial<ShopCard> = {}): ShopCard => ({
  uid: 's1', cardId: 'dw_ironlung', atk: 5, hp: 5, keywords: ['T'],
  buffs: [{ source: 'Ruby', attack: 5, health: 5, count: 5 }], ...over,
});
const spell = (id: string): BoardCard => ({ uid: 'sp', cardId: id, tribe: CARD_INDEX[id]!.tribe, attack: 0, health: 0, keywords: [], golden: false });

const run = (hero: string, o: ShopCard, over: Partial<RunState> = {}): RunState => ({
  ...createRun(1, hero), setId: 'set2', phase: 'recruit', embers: 99, hand: [], board: [], shop: [o],
  tavernBuyBonus: { atk: 4, hp: 4 }, tavernBuyBonusSources: { 'Staff of Guel': { atk: 4, hp: 4 } }, ...over,
} as RunState);

const look = (c: BoardCard | undefined) => c && {
  attack: c.attack, health: c.health, golden: c.golden, keywords: [...c.keywords].sort(),
  buffs: (c.buffs ?? []).map((b) => `${b.source} ${b.attack}/${b.health}`).sort(),
};
const taken = (s: RunState) => s.hand.find((c) => c.cardId === 'dw_ironlung');

const WAYS: Record<string, (o: ShopCard) => RunState> = {
  "Harlan's Buyout": (o) => reduce({ ...run('harlan', o), heroReady: true }, { type: 'heroPower' } as never),
  Lasso: (o) => reduce(run('warden', o, { hand: [spell('lasso')] }), { type: 'play', uid: 'sp' }),
  'Deep Delve Writ': (o) => {
    const writ = Object.values(CARD_INDEX).find((c) => c.effects.some((e) => e.do === 'spellStealShop' && (e.params as { tribe?: string }).tribe === 'dwarf'))!;
    return reduce(run('warden', o, { hand: [spell(writ.id)] }), { type: 'play', uid: 'sp' });
  },
};

describe('a minion taken from the Shop keeps everything the Shop showed (R-SHOP-TAKE-BUFFS-01)', () => {
  for (const golden of [false, true]) {
    for (const [name, take] of Object.entries(WAYS)) {
      it(`${name} gives the same ${golden ? 'Gilded ' : ''}minion a buy does`, () => {
        const o = offer(golden ? { golden: true } : {});
        const before = run('warden', o);
        const shown = offerBuyStats(before, o);
        const bought = look(taken(reduce(before, { type: 'buy', uid: 's1' })));
        const got = look(taken(take(o)));
        expect(got).toEqual(bought);
        expect([got!.attack, got!.health], 'exactly the numbers on the Shop card').toEqual([shown.attack, shown.health]);
        expect(got!.golden).toBe(golden);
      });
    }
  }

  it('a stolen spell is still a plain card', () => {
    // Lasso needs a minion in the row but may take the spell beside it: try seeds until it does.
    for (let rngCursor = 1; rngCursor < 50; rngCursor++) {
      const s = reduce(run('warden', offer(), { rngCursor, shop: [offer(), { uid: 's2', cardId: 'apples' }], hand: [spell('lasso')] }), { type: 'play', uid: 'sp' });
      const got = s.hand.find((c) => c.cardId === 'apples');
      if (!got) continue;
      expect([got.attack, got.health, got.golden, got.buffs]).toEqual([CARD_INDEX.apples!.attack, CARD_INDEX.apples!.health, false, undefined]);
      return;
    }
    throw new Error('no seed stole the spell');
  });
});
