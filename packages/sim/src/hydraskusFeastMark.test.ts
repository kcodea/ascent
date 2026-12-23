import { describe, it, expect } from 'vitest';
import { CARD_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, reduce, type BoardCard, type RunState } from './index';
import { replayEndOfTurn } from './recruit';

/**
 * HYDRASKUS, DEEP BREATHS (R-FX-HYDRA-BREATH-01): when his End of Turn is set off in the middle of the Shop (Dusk's power, a
 * Roomworks Shout) every meal his feast eats names him (`shopEaten[].feast`, display only), so his own effect plays with the bites.
 * No other Consume carries it.
 */
const body = (uid: string, cardId: string): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
};
function shop(board: BoardCard[]): RunState {
  const s = {
    ...createRun(11, 'runesmith', 'ascent', CONFIG.defaultLine, 'set2'),
    tribes: [...SETS.set2.tribes], wave: 7, tier: 3, phase: 'recruit', embers: 60, hand: [], board: [], recruitBuffFx: [],
    pool: Object.fromEntries(poolFor('set2').buyable.map((c) => [c.id, 5])),
  } as RunState;
  return { ...(reduce(s, { type: 'roll' }) as RunState), board } as RunState;
}

describe('Hydraskus: every meal of his feast names him', () => {
  it('his End of Turn fired mid-Shop: all three Demons eat, each meal marked with his uid', () => {
    const s = structuredClone(shop([body('hy', 'dm_hydraskus'), body('d0', 'dm_hank'), body('d1', 'dm_hank')]));
    expect(replayEndOfTurn(s, s.board[0]!)).toBe(true);
    expect(s.shopEaten?.map((e) => e.eaterUid)).toEqual(['hy', 'd0', 'd1']);
    for (const e of s.shopEaten ?? []) expect(e.feast).toBe('hy');
  });
  it('another Consume (Bob Blart) is not marked', () => {
    const s = structuredClone(shop([body('b', 'dm_gourmand')]));
    replayEndOfTurn(s, s.board[0]!);
    expect(s.shopEaten?.length).toBe(1);
    expect(s.shopEaten?.[0]?.feast).toBeUndefined();
  });
});
