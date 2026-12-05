import { describe, it, expect } from 'vitest';
import { createRun, type BoardCard, type RunState } from './state';
import { reduce } from './reducer';

/**
 * Scales ("give your Dragons +4/+5") and the Flagship ("give your Dwarves +2/+2") buff the BOARD only, never the hand
 * (Discord report 2026-12-04: Scales was growing Dragons in hand, as the Flagship did for Dwarves). "Your Dragons" are
 * the ones you control, and minions you control are on the board (owner ruling 2026-11-14). R-RUNE-SPELL-TRIBE-BOARD-01.
 */
const mk = (uid: string, cardId: string, tribe: string): BoardCard =>
  ({ uid, cardId, tribe, attack: 3, health: 3, keywords: [], golden: false } as BoardCard);
const spell = (uid: string): BoardCard => ({ uid, cardId: 'growth', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false } as BoardCard);

const run = (over: Partial<RunState>): RunState =>
  ({ ...createRun(1, 'magician'), setId: 'set2', phase: 'recruit', embers: 99, ...over } as RunState);

describe('Scales and the Flagship buff the board only (R-RUNE-SPELL-TRIBE-BOARD-01)', () => {
  it('Scales: the board Dragon grows, the hand Dragon does not', () => {
    let s = run({ runeScales: true, ownedRunes: ['rune_scales'], board: [mk('b', 'dragonling', 'dragon')], hand: [mk('h', 'dragonling', 'dragon'), spell('sp')] });
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'b' });
    const hand = s.hand.find((c) => c.uid === 'h')!;
    expect([hand.attack, hand.health]).toEqual([3, 3]);
    expect(s.board.find((c) => c.uid === 'b')!.buffs?.find((b) => b.source === 'Scales')).toMatchObject({ attack: 4, health: 5 });
  });

  it('the Flagship: the board Dwarf grows, the hand Dwarf does not', () => {
    let s = run({ runeFlagship: true, ownedRunes: ['rune_flagship'], board: [mk('b', 'dwarfling', 'dwarf')], hand: [mk('h', 'dwarfling', 'dwarf'), spell('sp')] });
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'b' });
    const hand = s.hand.find((c) => c.uid === 'h')!;
    expect([hand.attack, hand.health]).toEqual([3, 3]);
    expect(s.board.find((c) => c.uid === 'b')!.buffs?.find((b) => b.source === 'Flagship')).toMatchObject({ attack: 2, health: 2 });
  });
});
