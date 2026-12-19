/**
 * A GILDED MINION'S STATS FOLLOW BATTLEGROUNDS (owner ruling 2026-12-01, R-GILD-STATS-01).
 *
 * "If I buy 3 200/200 minions what are its stats" → it was 400/400 (the two best copies summed, the third thrown
 * away). Ruling: "It needs to follow battlegrounds logic". The Golden gets its base Golden stats (double the printed
 * base) plus the stat changes of ALL the copies that went in, added together; Attack and Health separately; a net
 * negative change is ignored, so the Golden never drops below its base Golden stats.
 *
 * Every case drives a real reducer action into `checkTriples` → `combineIntoGolden`.
 */
import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, GILD_FLOOR_SOURCE, type Action, type BoardCard, type RunState } from './index';
const ID = 'bronzewarden'; // a 3/3 with no effects: nothing but the triple moves its stats
const def = CARD_INDEX[ID]!;
const copy = (uid: string, attack = def.attack, health = def.health, buffs?: BoardCard['buffs']): BoardCard =>
  ({ uid, cardId: ID, tribe: def.tribe, attack, health, keywords: [...def.keywords], golden: false, ...(buffs ? { buffs } : {}) } as BoardCard);
const buffed = (uid: string, a: number, h: number): BoardCard =>
  copy(uid, def.attack + a, def.health + h, [{ source: 'Test', attack: a, health: h, count: 1 }]);

function run(over: Partial<RunState> = {}): RunState {
  const s = createRun(7, 'warden');
  return { ...s, wave: 3, tier: 3, embers: 30, phase: 'recruit', shop: [{ uid: 'o1', cardId: 'alley' }], board: [], hand: [], ...over } as RunState;
}
/** Buy an unrelated offer: the buy path's `checkTriples` combines whatever copies are already held. */
const settle = (s0: RunState): RunState => reduce(s0, { type: 'buy', uid: 'o1' } as Action);
const golden = (s: RunState): BoardCard => {
  const g = [...s.board, ...s.hand].filter((c) => c.cardId === ID && c.golden);
  expect(g, 'exactly one Gilded copy').toHaveLength(1);
  return g[0]!;
};
const ledger = (c: BoardCard): { attack: number; health: number } =>
  (c.buffs ?? []).reduce((t, b) => ({ attack: t.attack + b.attack, health: t.health + b.health }), { attack: 0, health: 0 });

describe('a triple sums the stat changes of ALL copies (R-GILD-STATS-01)', () => {
  it('owner example: three 200/200 copies of a 3/3 gild into 6/6 + 3 x 197 = 597/597', () => {
    const s = settle(run({ board: [buffed('b1', 197, 197), buffed('b2', 197, 197)], hand: [buffed('h1', 197, 197)] }));
    const g = golden(s);
    expect([g.attack, g.health]).toEqual([597, 597]);
    // The inspect breakdown still adds up to the stats over the Gilded base.
    expect(ledger(g)).toEqual({ attack: 591, health: 591 });
  });

  it('three unbuffed 3/3s gild into 6/6', () => {
    const g = golden(settle(run({ board: [copy('b1'), copy('b2'), copy('b3')] })));
    expect([g.attack, g.health]).toEqual([6, 6]);
    expect(g.buffs).toBeUndefined();
  });

  it('a -2/-2 copy, a +7/+7 copy and a plain one gild into the base Gilded stats +5/+5', () => {
    const minus = copy('b1', 1, 1, [{ source: 'Shrink', attack: -2, health: -2, count: 1 }]);
    const g = golden(settle(run({ board: [minus, buffed('b2', 7, 7), copy('b3')] })));
    expect([g.attack, g.health]).toEqual([11, 11]);
    expect(ledger(g)).toEqual({ attack: 5, health: 5 });
  });

  it('three 3/3s shrunk to 1/1 gild into 6/6: a net negative change is ignored, and the ledger records the top-up', () => {
    const shrunk = (uid: string): BoardCard => copy(uid, 1, 1, [{ source: 'Shrink', attack: -2, health: -2, count: 1 }]);
    const g = golden(settle(run({ board: [shrunk('b1'), shrunk('b2'), shrunk('b3')] })));
    expect([g.attack, g.health]).toEqual([6, 6]);
    expect(g.buffs?.find((b) => b.source === GILD_FLOOR_SOURCE)).toMatchObject({ attack: 6, health: 6 });
    expect(ledger(g), 'the breakdown nets to zero, matching the base Gilded stats').toEqual({ attack: 0, health: 0 });
  });

  it('Attack and Health are floored separately', () => {
    const mixed = (uid: string): BoardCard => copy(uid, 1, 7, [{ source: 'Mixed', attack: -2, health: 4, count: 1 }]);
    const g = golden(settle(run({ board: [mixed('b1'), mixed('b2'), mixed('b3')] })));
    expect([g.attack, g.health]).toEqual([6, 6 + 12]);
  });

  it('Golden Gild of 2 copies (Gilded Shortcut): both copies\' changes are summed onto the Gilded base', () => {
    const g = golden(settle(run({ gildCopies: 2, board: [buffed('b1', 10, 4), buffed('b2', 5, 20)] } as Partial<RunState>)));
    expect([g.attack, g.health]).toEqual([6 + 15, 6 + 24]);
  });

  it('Golden Gild of 2 copies never falls below the base Gilded stats', () => {
    const minus = copy('b1', 1, 1, [{ source: 'Shrink', attack: -2, health: -2, count: 1 }]);
    const g = golden(settle(run({ gildCopies: 2, board: [minus, buffed('b2', 1, 1)] } as Partial<RunState>)));
    expect([g.attack, g.health], 'net -1/-1 is ignored (two-best summed to 5/5)').toEqual([6, 6]);
  });

  it('a mixed board + hand triple keeps every copy, including the smallest', () => {
    const s = settle(run({ board: [buffed('b1', 8, 1), buffed('b2', 2, 2)], hand: [buffed('h1', 1, 9)] }));
    const g = golden(s);
    expect(s.board.some((c) => c.cardId === ID), 'both board copies were consumed').toBe(false);
    // Two-best kept only h1 + b1 (15/16); the smallest copy's +2/+2 now lands too.
    expect([g.attack, g.health]).toEqual([6 + 11, 6 + 12]);
    expect(ledger(g)).toEqual({ attack: 11, health: 12 });
  });
});

/**
 * CARRIED BONUSES (owner add-on 2026-12-01: "make sure rubies and that style 'carrying' buff also comes over"). A Ruby
 * lands as stats plus a 'Ruby' ledger row, so the stat merge carries it from every copy; the other carried fields go
 * through `gildCarriedMerge`.
 */
describe('a triple carries every copy\'s Rubies and carried bonuses', () => {
  const ruby = (uid: string, a: number, h: number): BoardCard =>
    copy(uid, def.attack + a, def.health + h, [{ source: 'Ruby', attack: a, health: h, count: 1 }]);
  const rubyRow = (c: BoardCard) => c.buffs?.find((b) => b.source === 'Ruby');

  it('a Ruby-buffed copy plus two plain copies keeps the Ruby gain (the card view: packages/ui/src/gildMergeText.test.ts)', () => {
    const g = golden(settle(run({ board: [copy('b1'), ruby('b2', 4, 4)], hand: [copy('h1')] })));
    expect([g.attack, g.health]).toEqual([6 + 4, 6 + 4]);
    expect(rubyRow(g)).toMatchObject({ attack: 4, health: 4 });
  });

  it('Rubies on all three copies all come over (was: the weakest copy\'s Rubies were lost)', () => {
    const g = golden(settle(run({ board: [ruby('b1', 3, 3), ruby('b2', 2, 2)], hand: [ruby('h1', 1, 1)] })));
    expect([g.attack, g.health]).toEqual([12, 12]);
    expect(rubyRow(g)).toMatchObject({ attack: 6, health: 6, count: 3 });
  });

  it('banks and tallies sum, sets union, one-combat enchants carry', () => {
    const a = { ...copy('b1'), impBank: { attack: 2, health: 1 }, attachments: 1, addedTribes: ['mech'], bloodlust: true } as BoardCard;
    const b = { ...copy('b2'), impBank: { attack: 1, health: 1 }, attachments: 2, addedTribes: ['mech', 'demon'] } as BoardCard;
    const c = { ...copy('h1'), eotBonus: 3, rallySpreadAtk: 2 } as BoardCard;
    const g = golden(settle(run({ board: [a, b], hand: [c] })));
    expect(g.impBank).toEqual({ attack: 3, health: 2 });
    expect(g.attachments).toBe(3);
    expect([...(g.addedTribes ?? [])].sort()).toEqual(['demon', 'mech']);
    expect(g.bloodlust).toBe(true);
    expect(g.eotBonus).toBe(3);
    expect(g.rallySpreadAtk).toBe(2);
  });

  it('grafts: a standing graft every copy carries stays once, an earned graft comes over from its copy', () => {
    const standing = { on: 'onDeath', do: 'deathrattleGetRubies', params: { count: 1, fixed: true } } as const;
    const earned = { on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'impscrap', count: 1 } } as const;
    const g = golden(settle(run({
      board: [{ ...copy('b1'), grantedEffects: [standing, earned, earned] } as BoardCard, { ...copy('b2'), grantedEffects: [standing] } as BoardCard],
      hand: [{ ...copy('h1'), grantedEffects: [standing, earned] } as BoardCard],
    })));
    expect(g.grantedEffects?.filter((e) => e.do === 'deathrattleGetRubies')).toHaveLength(1);
    expect(g.grantedEffects?.filter((e) => e.do === 'deathrattleSummon')).toHaveLength(3);
  });

  it('a banked next-combat keyword on a copy now names the Gilded minion', () => {
    const s = settle(run({ board: [copy('b1'), copy('b2')], hand: [copy('h1')], pendingCombatKeywords: [{ uid: 'b2', keyword: 'R' }] } as Partial<RunState>));
    const g = golden(s);
    expect(s.pendingCombatKeywords).toEqual([{ uid: g.uid, keyword: 'R' }]);
  });
});
