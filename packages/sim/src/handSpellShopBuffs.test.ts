/**
 * R-HANDSPELL-SHOPBUFF-01 — the card-minted hand spells (Tower Shield, Clue) are SHOP SPELLS in every rule.
 *
 * Owner 2026-12-02: "keep it as a shop spell but give it the shop spell name and icon".
 * Owner 2026-12-03: "looks like tower shields are not getting shop spell buffs".
 *
 * They used to be the Gift class (`gift: true`): flat (Tower Shield's `flat: true`), never read the run's spell power
 * or Sugarnova's pending bonus, cast through the Gift branch (Yazzus the only multiplier), and `isShopPoolSpell`
 * refused them, so "when you cast a Shop spell" (Goldilox, Cinderchef, Rubywire, Wizened Gems) never heard them. Now
 * they carry `mintedShopSpell` and cast down the ONE Shop-spell path like a bought Shop spell.
 */
import { describe, it, expect } from 'vitest';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { spellAttackBonus, spellCasts, spellDisplayText, spellHealthBonus } from './recruit';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const spell = (uid: string, cardId: string): BoardCard => body(uid, cardId, { tribe: 'neutral', attack: 0, health: 1 });
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), setId: 'set3', phase: 'recruit', embers: 30, tier: 6, tribes: ['kobold', 'dwarf', 'undead', 'spirit', 'celestial'],
    pool: Object.fromEntries(poolFor('set3').buyable.map((c) => [c.id, 5])), recruitBuffFx: [], ...over } as RunState);
const play = (s: RunState, uid: string, targetUid: string): RunState => reduce(s, { type: 'play', uid, targetUid } as Action);
const at = (cards: readonly BoardCard[], uid: string): BoardCard => cards.find((c) => c.uid === uid)!;
const stats = (c: BoardCard): [number, number] => [c.attack, c.health];
/** The target: a vanilla 1/1 with nothing that reacts to a spell. */
const TARGET = Object.values(CARD_INDEX).find((c) => c && !c.spell && !c.token && !c.ruby && c.effects.length === 0 && c.keywords.length === 0 && c.tier === 1)!.id;
/** Two different Shop spell buffs: banked spell power (+1/+2) and Sugarnova's pending next-Shop-spell bonus (+4/+4). */
const BUFFS = { spellBonus: { attack: 1, health: 2 }, nextSpellBonus: { attack: 4, health: 4 } } as Partial<RunState>;

describe('Tower Shield takes every Shop spell buff (R-HANDSPELL-SHOPBUFF-01)', () => {
  it('is a card-minted Shop spell: not a Gift, never sold or Discovered', () => {
    const d = CARD_INDEX['tower_shield']!;
    expect([d.gift, d.mintedShopSpell]).toEqual([undefined, true]);
    for (const set of ['set1', 'set2', 'set3', 'set4'] as const) expect(poolFor(set).all.some((c) => c.id === 'tower_shield'), set).toBe(false);
  });

  it('two Shop spell buffs (spell power + Sugarnova\'s pending bonus) both land: +2/+1 becomes +7/+7, and Sugarnova is spent', () => {
    let s = run({ board: [body('t', TARGET)], hand: [spell('ts', 'tower_shield')], ...BUFFS });
    const before = stats(at(s.board, 't'));
    s = play(s, 'ts', 't');
    const t = at(s.board, 't');
    expect([t.attack - before[0], t.health - before[1]]).toEqual([2 + 1 + 4, 1 + 2 + 4]);
    expect(t.keywords).toContain('T');
    expect(s.nextSpellBonus, 'the next-Shop-spell bonus is spent on it').toBeUndefined();
  });

  it('the printed value is the boosted one (the hand chain: ui/src/handSpellShopBuffText.test.ts)', () => {
    const s = run({ ...BUFFS });
    expect(spellDisplayText('tower_shield', spellAttackBonus(s), 0, spellHealthBonus(s))).toContain('{{+7/+7}}');
    // No buff: the printed base, no false green.
    expect(spellDisplayText('tower_shield', 0, 0, 0)).toBe(CARD_INDEX['tower_shield']!.text);
  });

  it('a Shop-spell cast multiplier repeats it (Comet / Nimbus "next spell" charge), each cast at the boosted value', () => {
    let s = run({ board: [body('t', TARGET)], hand: [spell('ts', 'tower_shield')], spellBonus: { attack: 1, health: 1 }, nextSpellExtraCasts: 1 });
    expect(spellCasts(s, CARD_INDEX['tower_shield']!)).toBe(2);
    const before = stats(at(s.board, 't'));
    s = play(s, 'ts', 't');
    expect([at(s.board, 't').attack - before[0], at(s.board, 't').health - before[1]]).toEqual([2 * 3, 2 * 2]);
  });

  it('casting it fires "when you cast a Shop spell" exactly once: Goldilox +3/+2 (gilded +6/+4), and the Shop-spell tally', () => {
    let s = run({
      board: [body('t', TARGET), body('g', 'dw3_goldilox'), body('gg', 'dw3_goldilox', { golden: true, attack: 4, health: 4 })],
      hand: [spell('ts', 'tower_shield')],
    });
    const spellsBefore = s.spellsCast;
    s = play(s, 'ts', 't');
    expect(at(s.board, 'g').buffs?.find((b) => b.source === 'Goldilox')).toMatchObject({ attack: 3, health: 2 });
    expect(at(s.board, 'gg').buffs?.find((b) => b.source === 'Goldilox')).toMatchObject({ attack: 6, health: 4 });
    expect(stats(at(s.board, 'g')), 'once, not twice').toEqual([2 + 3, 2 + 2]);
    expect(s.shopSpellsThisTurn).toBe(1);
    expect(s.spellsCast).toBe(spellsBefore + 1);
  });

  it('is deterministic: the same play from the same state lands the same run', () => {
    const mk = (): RunState => play(run({ board: [body('t', TARGET), body('g', 'dw3_goldilox')], hand: [spell('ts', 'tower_shield')], ...BUFFS }), 'ts', 't');
    expect(mk()).toEqual(mk());
  });
});

describe('Clue follows the same rule (R-HANDSPELL-SHOPBUFF-01)', () => {
  it('is a card-minted Shop spell, not a Gift', () => {
    expect([CARD_INDEX['clue']!.gift, CARD_INDEX['clue']!.mintedShopSpell]).toEqual([undefined, true]);
  });

  it('two Shop spell buffs fold into the grant, never into the improve: +1/+1 becomes +6/+7, then the Clue value climbs by +1/+1', () => {
    let s = run({ board: [body('t', TARGET)], hand: [spell('c1', 'clue'), spell('c2', 'clue')], ...BUFFS });
    const before = stats(at(s.board, 't'));
    s = play(s, 'c1', 't');
    expect([at(s.board, 't').attack - before[0], at(s.board, 't').health - before[1]]).toEqual([1 + 1 + 4, 1 + 2 + 4]);
    expect(s.clueBonus, 'the improve stays +1').toBe(1);
    expect(s.nextSpellBonus).toBeUndefined();
    // The second Clue: base 2/2 + the banked spell power (Sugarnova is spent).
    const mid = stats(at(s.board, 't'));
    s = play(s, 'c2', 't');
    expect([at(s.board, 't').attack - mid[0], at(s.board, 't').health - mid[1]]).toEqual([2 + 1, 2 + 2]);
  });

  it('the printed value folds the buffs and the Clue value; the improve stays +1/+1', () => {
    const s = run({ ...BUFFS, clueBonus: 2 });
    const t = spellDisplayText('clue', spellAttackBonus(s), 0, spellHealthBonus(s), 0, 0, 0, { clueBonus: 2 });
    expect(t).toContain('{{+8/+9}}');
    expect(t).toContain('Improve your Clues by **+1/+1**');
  });

  it('casting it fires "when you cast a Shop spell" once (Goldilox)', () => {
    let s = run({ board: [body('t', TARGET), body('g', 'dw3_goldilox')], hand: [spell('c', 'clue')] });
    s = play(s, 'c', 't');
    expect(stats(at(s.board, 'g'))).toEqual([2 + 3, 2 + 2]);
    expect(s.shopSpellsThisTurn).toBe(1);
  });
});

describe('a Gift is still not a Shop spell (owner: Gifts are not Shop spells)', () => {
  it('a Gift cast neither feeds Goldilox nor the Shop-spell tally', () => {
    const gift = CARD_INDEX['gift_unbridled']!;
    expect(gift.gift).toBe(true);
    let s = run({ board: [body('t', TARGET), body('g', 'dw3_goldilox')], hand: [spell('gf', gift.id)] });
    s = play(s, 'gf', 't');
    expect(stats(at(s.board, 'g'))).toEqual([2, 2]);
    expect(s.shopSpellsThisTurn ?? 0).toBe(0);
  });
});
