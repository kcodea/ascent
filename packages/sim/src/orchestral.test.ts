/** ORCHESTRAL (Season 1, R-S6-ORCHESTRAL-01): Conductor, Symphony and Phil Harmonic share one run-wide count of improves, and each grows by its OWN amount; Chamber hands them out. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, forkedCardId, poolFor } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { conductorText } from '../../ui/src/cardText';
import { combatPreviewFold } from '../../ui/src/runBuffs';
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

  it('each grows by its OWN amount: a Conductor played gives Phil Harmonic +1/+1, Phil Harmonic sold gives Conductor and Symphony +2/+2', () => {
    let s = run({ board: [card(PLAIN, 'a'), card(P, 'p')], hand: [card(C, 'c')] });
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 0 });
    expect(got(s, 'a')).toEqual([2, 2]);
    expect(s.orchestralImproves).toBe(1);
    expect(conductorText(P, false, 0, 1), 'one improve is +1/+1 for him').toContain('{{+2/+2}}');
    s = reduce(s, { type: 'sell', uid: 'p' });
    expect([got(s, 'a'), got(s, 'c')], 'he gives 1 + 1').toEqual([[4, 4], [2, 2]]);
    expect(s.orchestralImproves).toBe(2);
    for (const id of [C, S]) expect(conductorText(id, false, 0, 2), 'two improves of +2/+2').toContain('{{+6/+6}}');
    expect(conductorText(P, false, 0, 2)).toBe('**Orchestral.** **Sell:** give your minions **{{+3/+3}}** and improve your **Orchestral** minions.');
  });

  it('Phil Harmonic sold first: the next Conductor gives +4/+4, not +3/+3', () => {
    let s = run({ board: [card(PLAIN, 'a'), card(P, 'p')], hand: [card(C, 'c')] });
    s = reduce(s, { type: 'sell', uid: 'p' });
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 0 });
    expect(got(s, 'a')).toEqual([1 + 4, 1 + 4]);
  });

  it('a game or board from before the count keeps the stats it had', () => {
    let s = run({ board: [card(PLAIN, 'a'), card(P, 'p')], conductorBuff: 3 });
    expect(conductorText(P, false, 3)).toContain('{{+4/+4}}');
    s = reduce(s, { type: 'sell', uid: 'p' });
    expect([got(s, 'a'), s.conductorBuff, s.orchestralImproves]).toEqual([[4, 4], 3, 1]);
  });

  it('every trigger of the Shout improves, and Gilded doubles both halves', () => {
    const s = run({ board: [card(PLAIN, 'a'), card(C, 'c', { golden: true })] });
    replayBattlecry(s, s.board[1]!);
    expect([got(s, 'a'), s.orchestralImproves]).toEqual([[4, 4], 2]);
    replayBattlecry(s, s.board[1]!);
    expect([got(s, 'a'), s.orchestralImproves]).toEqual([[16, 16], 4]);
  });

  it('in combat: either side pays its own amount, and the improvement is carried home', () => {
    const bm = (cardId: string, uid: string, extra: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack: 1, health: 90, sourceUid: uid, keywords: [], ...extra } as BoardMinion);
    for (const id of [C, S]) {
      const band = [bm('dw_orin', 'l'), bm(id, 'c', { health: 1, partingCry: true } as Partial<BoardMinion>), bm('dw_orin', 'r')], foe = [bm(PLAIN, 'x', { attack: 6 })];
      const pays = (events: readonly { type: string }[]): boolean => events.some((e) => e.type === 'buff' && (e as unknown as { attack: number }).attack === 4);
      const mine = simulate(band, foe, makeRng(5), CARD_INDEX, combatSide({ tier: 4, orchestralImproves: 1 }), combatSide({ tier: 4 }));
      expect([pays(mine.events), mine.playerShoutCarry?.orchestralImproves, combatPreviewFold(mine.events, mine.events.length).orchestral], id).toEqual([true, 1, 1]);
      const theirs = simulate(foe, band, makeRng(5), CARD_INDEX, combatSide({ tier: 4 }), combatSide({ tier: 4, orchestralImproves: 1 }));
      expect([pays(theirs.events), theirs.playerShoutCarry?.orchestralImproves ?? 0, combatPreviewFold(theirs.events, theirs.events.length).orchestralEnemy, theirs.enemyScalers?.orchestralImproves], id).toEqual([true, 0, 1, 1]);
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
