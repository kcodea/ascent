import { CARD_INDEX } from '@game/content';
import { describe, expect, it } from 'vitest';
import { createRun, reduce, type RunState } from './index';
import type { BoardCard } from './state';

/** The Shop shows every Shout on its own, so what a Shout gave says how often it fired (R-CAPTAIN-HORN-01). Display only. */
const body = (uid: string, cardId: string, o: Partial<BoardCard> = {}): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]?.tribe ?? 'neutral', attack: 3, health: 3, keywords: [], golden: false, ...o }) as BoardCard;
const play = (board: BoardCard[], captain: Partial<BoardCard> = {}): RunState =>
  reduce({ ...createRun(11), embers: 30, shop: [], board, hand: [body('cap', 'dw_ironlung', captain)] }, { type: 'play', uid: 'cap', toIndex: 0 });
const given = (s: RunState) => s.recruitBuffFx.filter((e) => e.sourceUid === 'cap').map((e) => [e.targetUid, e.attack, e.health, e.shoutFires]);

describe('Warhorn Captain says how often his Shout fired (R-CAPTAIN-HORN-01)', () => {
  it('once, and twice beside Drakko: the sum, with the count', () => {
    const dwarf = body('d', 'dw_brunni');
    expect(given(play([dwarf]))).toEqual([['d', 3, 2, 1]]);
    const twice = play([dwarf, body('k', 'drummer')]);
    expect(given(twice)).toEqual([['d', 6, 4, 2]]);
    expect(twice.board.find((c) => c.uid === 'd')).toMatchObject({ attack: 9, health: 7 });
  });
  it('with no other Dwarf there is nothing to show it on, and the Shout is still counted', () => {
    const s = play([body('n', 'sandbag')]);
    expect(given(s)).toEqual([]);
    expect(s.lastShoutFiresBy?.dw_ironlung).toBe(1);
  });
});
