/** ORCHESTRAL (Season 1, R-S6-ORCHESTRAL-01): Conductor, Symphony and Phil Harmonic share one run-wide improvement; Chamber hands them out. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, forkedCardId, poolFor } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { conductorText } from '../../ui/src/cardText';
import { replayBattlecry } from './recruit';
import { createRun, reduce, type BoardCard, type RunState } from './index';

const C = 's6_n2_conductor', S = 's6_n_symphony', P = 's6_n_phil', H = 's6_n_chamber', PLAIN = 'sandbag';
const card = (cardId: string, uid: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...extra };
};
const run = (over: Partial<RunState>): RunState => ({ ...createRun(1), setId: 'set7', phase: 'recruit', tier: 5, embers: 40, hand: [], shop: [], ...over } as RunState);
const got = (s: RunState, uid: string): number[] => { const c = s.board.find((x) => x.uid === uid)!, d = CARD_INDEX[c.cardId]!; return [c.attack - d.attack, c.health - d.health]; };

describe('Orchestral minions', () => {
  it('are Conductor, Symphony and Phil Harmonic; the season sells all four cards', () => {
    const pool = poolFor('set7').buyable;
    expect(pool.filter((c) => c.orchestral).map((c) => c.id).sort()).toEqual([C, P, S].sort());
    expect(pool.some((c) => c.id === H)).toBe(true);
    expect(pool.some((c) => c.id === 'n2_conductor'), 'the old one left with its fork').toBe(false);
    expect(forkedCardId('set7', 'n2_conductor')).toBe(C);
  });

  it('the horn player is Phil Harmonic; only the Beast is just Phil', () => {
    expect(CARD_INDEX[P]!.name).toBe('Phil Harmonic');
    expect(poolFor('set7').buyable.filter((c) => c.name === 'Phil').map((c) => c.id)).toEqual(['s6_b_phil']);
  });

  it('a Conductor played improves Phil, and Phil sold improves Conductor', () => {
    let s = run({ board: [card(PLAIN, 'a'), card(P, 'p')], hand: [card(C, 'c')] });
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 0 });
    expect(got(s, 'a')).toEqual([2, 2]);
    expect(s.conductorBuff).toBe(2);
    s = reduce(s, { type: 'sell', uid: 'p' });
    expect([got(s, 'a'), got(s, 'c')], 'Phil gives 1 + 2').toEqual([[5, 5], [3, 3]]);
    expect(s.conductorBuff, 'then improves by his own +1/+1').toBe(3);
    expect(conductorText(C, false, 3)).toContain('{{+5/+5}}');
    expect(conductorText(P, false, 3)).toBe('**Orchestral.** **Sell:** give your minions **{{+4/+4}}** and improve your **Orchestral** minions.');
  });

  it('every trigger of the Shout improves, and Gilded doubles both halves', () => {
    const s = run({ board: [card(PLAIN, 'a'), card(C, 'c', { golden: true })] });
    replayBattlecry(s, s.board[1]!);
    expect([got(s, 'a'), s.conductorBuff]).toEqual([[4, 4], 4]);
    replayBattlecry(s, s.board[1]!);
    expect([got(s, 'a'), s.conductorBuff]).toEqual([[16, 16], 8]);
  });

  it('in combat: either side pays its own amount, and the improvement is carried home', () => {
    const bm = (cardId: string, uid: string, extra: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack: 1, health: 90, sourceUid: uid, keywords: [], ...extra } as BoardMinion);
    for (const id of [C, S]) {
      const band = [bm('dw_orin', 'l'), bm(id, 'c', { health: 1, partingCry: true } as Partial<BoardMinion>), bm('dw_orin', 'r')], foe = [bm(PLAIN, 'x', { attack: 6 })];
      const pays = (events: readonly { type: string }[]): boolean => events.some((e) => e.type === 'buff' && (e as unknown as { attack: number }).attack === 5);
      const mine = simulate(band, foe, makeRng(5), CARD_INDEX, combatSide({ tier: 4, conductorBuff: 3 }), combatSide({ tier: 4 }));
      expect([pays(mine.events), mine.playerShoutCarry?.conductorBuff], id).toEqual([true, 2]);
      const theirs = simulate(foe, band, makeRng(5), CARD_INDEX, combatSide({ tier: 4 }), combatSide({ tier: 4, conductorBuff: 3 }));
      expect([pays(theirs.events), theirs.playerShoutCarry?.conductorBuff ?? 0], id).toEqual([true, 0]);
    }
  });

  it('Chamber gets one Orchestral minion at End of Turn, Gilded two', () => {
    for (const golden of [false, true]) {
      const s = reduce(run({ board: [card(H, 'h', { golden })] }), { type: 'faceOmen' });
      const hand = s.hand.map((c) => c.cardId);
      expect(hand).toHaveLength(golden ? 2 : 1);
      expect(hand.every((id) => CARD_INDEX[id]!.orchestral)).toBe(true);
    }
  });
});
