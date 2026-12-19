import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';

/**
 * R-RUNE-FIRST-SHOP-SPELL-01 (owner report 2026-12-09, Recollection: "i used a gift first and it broke it ... should
 * always grant the first shop spell that you cast that turn even if its the 3rd spell").
 */
const minion = (uid: string, cardId: string): BoardCard => ({ uid, cardId, tribe: 'dragon', attack: 3, health: 5, keywords: [], golden: false });
const spell = (uid: string, cardId: string): BoardCard => ({ uid, cardId, tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false });
const run = (hand: BoardCard[]): RunState => ({ ...createRun(1), phase: 'recruit', embers: 20, board: [minion('m1', 'd2_chronicler')], hand });
const cast = (s: RunState, uid: string): RunState => reduce(s, { type: 'play', uid });

describe('the turn\'s first Shop spell', () => {
  it('the Gift used here really is a Gift, and Growth is a plain Shop spell', () => {
    expect(CARD_INDEX['gift_encore']?.gift).toBe(true);
    expect(CARD_INDEX['growth']?.spell && !CARD_INDEX['growth']?.gift).toBe(true);
  });

  it('a Gift cast first does not use up the record: the Shop spell after it is the first', () => {
    let s = cast(run([spell('g', 'gift_encore'), spell('sp', 'growth')]), 'g');
    expect(s.spellsThisTurn, 'the Gift counts as a cast').toBe(1);
    expect(s.firstSpellThisTurnId, 'a Gift is never the record').toBeUndefined();
    s = cast(s, 'sp');
    expect(s.firstSpellThisTurnId).toBe('growth');
  });

  it('it stays the FIRST Shop spell: a later Shop spell or Gift never replaces it', () => {
    let s = run([spell('g', 'gift_encore'), spell('a', 'growth'), spell('b', 'apples')]);
    s = cast(cast(cast(s, 'a'), 'b'), 'g');
    expect(s.firstSpellThisTurnId).toBe('growth');
  });
});
