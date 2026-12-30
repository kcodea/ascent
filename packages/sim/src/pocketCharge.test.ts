/**
 * MERRIN'S CHARGES (owner balance 2026-12-29): "merrin: hero power gains a charge every 10 friendly deaths. (counts
 * progress through combats)". One running count over fights and the Shop; each 10th banks one more use of Pocket Magic.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, deserialize, heroPowerText, reduce, serialize, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { pocketChargeView, pocketUsesBadge } from './pocketCharge';
import { destroyMinionInShop, makeContext } from './recruit';

const card = (uid: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX['sandbag']!;
  return { uid, cardId: 'sandbag', tribe: d.tribe, attack: 1, health: 1, keywords: [], golden: false, ...extra };
};
const run = (over: Partial<RunState> = {}, hero = 'merrin'): RunState =>
  ({ ...createRun(7, hero), phase: 'recruit', embers: 20, heroReady: true, hand: [], board: [], ...over } as RunState);
const WALL = (wave: number): BoardSnapshot => ({
  v: 1, wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'sandbag', attack: 100, health: 100000, keywords: [] }], seed: 1, origin: 'self',
});
/** A lost fight: all `n` friendly minions die. */
const lose = (s: RunState, n: number): RunState => {
  const board = Array.from({ length: n }, (_, i) => card(`m${i}`));
  return reduce(reduce({ ...s, board, armor: 99, servedBoards: { [s.wave]: WALL(s.wave) } } as RunState, { type: 'faceOmen' }), { type: 'resolveCombat' });
};

describe('Merrin: a Pocket Magic charge every 10 friendly deaths', () => {
  it('the count carries from fight to fight: 6 then 6 = one charge and 2 over', () => {
    let s = lose(run(), 6);
    expect(pocketChargeView(s)).toEqual({ deaths: 6, charges: 0 });
    expect(heroPowerText(s)).toBe('Get a random Shop spell. Every **10** friendly deaths, gain a charge (**4** more to go, **0** banked).');
    s = lose({ ...s, phase: 'recruit' }, 6);
    expect(pocketChargeView(s)).toEqual({ deaths: 2, charges: 1 });
    expect(heroPowerText(s)).toContain('(**8** more to go, **1** banked)');
  });
  it('a death in the Shop counts too', () => {
    const s = structuredClone(run({ pocketDeaths: 9, board: [card('d')] }));
    destroyMinionInShop(makeContext(s), s.board[0]!);
    expect(pocketChargeView(s)).toEqual({ deaths: 0, charges: 1 });
  });
  it('a charge is one more use, after the turn\'s own, at the same price; it stays until used', () => {
    let s = run({ pocketCharges: 1 });
    s = reduce(s, { type: 'heroPower' });
    expect([s.hand.length, s.embers, s.heroReady, s.pocketCharges]).toEqual([1, 19, false, 1]);
    const spent = reduce(s, { type: 'heroPower' });
    expect([spent.hand.length, spent.embers, spent.pocketCharges]).toEqual([2, 18, 0]);
    expect(reduce(spent, { type: 'heroPower' }), 'nothing left').toBe(spent);
    expect(lose({ ...s, hand: [] }, 1).pocketCharges, 'kept into the next turn').toBe(1);
  });
  it('a use that cannot be paid keeps the charge', () => {
    const s = run({ heroReady: false, pocketCharges: 1, embers: 0 });
    expect(reduce(s, { type: 'heroPower' })).toBe(s);
  });
  it('charges stack, survive a save, and show as a uses badge from 2', () => {
    const s = deserialize(serialize(run({ pocketCharges: 2, pocketDeaths: 7 })));
    expect(pocketChargeView(s)).toEqual({ deaths: 7, charges: 2 });
    expect(pocketUsesBadge(s, 1)).toBe(3);
    expect(pocketUsesBadge(s, 0, 3), 'a charge earned mid-fight shows at once').toBe(3);
    expect(pocketUsesBadge({ pocketCharges: 0, pocketDeaths: 0 }, 1)).toBeNull();
  });
  it('another hero counts nothing', () => {
    const s = lose(run({}, 'warden'), 6);
    expect([s.pocketDeaths ?? 0, s.pocketCharges ?? 0]).toEqual([0, 0]);
  });
});
