/**
 * R-GAIN-CARD-EOT-02 (owner 2026-12-23: "it showed 7/7, then showed 6/7 when the curtain was closing"): WHATEVER End of
 * Turn effect puts a card in the hand, "a card was added to your hand" fires inside that step. Eugie's seventh card came
 * from Earwing at End of Turn; it was only counted by the end-of-action hand check, after the fight was built, so
 * the tally never moved on Earwing's beat, jumped at the commit, and the fight showed 6 of 7.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, reduceWithPresentation, type BoardCard, type RunState } from './index';

const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', tier: 4, embers: 10, hand: [], board, ...over } as RunState);
const eugie = (): BoardCard => bc('eu', 's6_eugie', { minionQuestOwner: 'eu', minionQuestProgress: 6 });
const pimm = CARD_INDEX['dw_pimm']!;

describe('End of Turn: a card added to hand counts in that step, whatever added it (R-GAIN-CARD-EOT-02)', () => {
  it('the Brood Whelp Eugie counted is in the fight: 7 of 7 on the board and in combat', () => {
    const after = reduce(run([eugie(), bc('he', 'd2_herald')]), { type: 'faceOmen' });
    expect(after.phase).toBe('combat');
    expect(after.hand.map((c) => c.cardId)).toEqual(['d2_broodwhelp']);
    expect(after.board.find((c) => c.uid === 'eu')!.minionQuestProgress, 'counted once').toBe(7);
    expect(after.lastCombat!.initial.player.find((m) => m.cardId === 's6_eugie')!.minionQuestProgress).toBe(7);
  });

  it('the count rides the beat of the minion that gave the card', () => {
    const { batch, state } = reduceWithPresentation(run([eugie(), bc('he', 'd2_herald')]), { type: 'faceOmen' }, true);
    const trigger = batch!.events.find((e) => e.type === 'sourceTrigger' && e.source.uid === 'he')!;
    const tick = batch!.events.find((e) => e.type === 'counterChanged' && e.counter === 'minionQuest:eu');
    expect(tick, 'the count has an event').toBeTruthy();
    expect(tick!.parentId).toBe(trigger.id);
    expect(state.board.find((c) => c.uid === 'eu')!.minionQuestProgress).toBe(7);
  });

  it('Gangplank\'s buff for that card is in the fight, paid once', () => {
    const after = reduce(run([bc('g', 'dw_gangplank'), bc('he', 'd2_herald'), bc('y', 'dw_pimm')]), { type: 'faceOmen' });
    const fought = after.lastCombat!.initial.player.find((m) => m.cardId === 'dw_pimm')!;
    const home = after.board.find((c) => c.uid === 'y')!;
    expect([fought.attack, fought.health]).toEqual([pimm.attack + 3, pimm.health + 2]);
    expect([home.attack, home.health]).toEqual([pimm.attack + 3, pimm.health + 2]);
  });

  it('Re-Pete\'s Second Hand counts before the fight, under his own beat', () => {
    const s = { ...run([eugie()], { wave: 3, hand: [bc('h', 'dw_pimm')] }), heroId: 'repete' } as RunState;
    const { batch, state } = reduceWithPresentation(s, { type: 'faceOmen' }, true);
    expect(state.hand, 'the copy arrived').toHaveLength(2);
    expect(state.lastCombat!.initial.player.find((m) => m.cardId === 's6_eugie')!.minionQuestProgress).toBe(7);
    expect(batch!.events.some((e) => e.type === 'counterChanged' && e.counter === 'minionQuest:eu')).toBe(true);
  });
});
