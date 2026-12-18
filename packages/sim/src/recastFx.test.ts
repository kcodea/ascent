/**
 * THE CAST-AGAIN CHANNEL (R-FX-MULTICAST-DROP-01, owner 2026-12-18): when a spell is cast again where it just landed,
 * the sim tells the presentation ONCE PER EXTRA CAST, so the copy of the spell that comes down ("Drop in") is counted at
 * the signal and never guessed in the UI. Presentation only: the stats are the same with or without it.
 *
 * The picture half is packages/ui/src/multicast/drop.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, spellCasts, type Action, type BoardCard, type RunState } from './index';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: 2, health: 2, keywords: [], golden: false, ...over } as BoardCard;
};
const spell = (uid: string, cardId: string): BoardCard =>
  ({ uid, cardId, tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false } as BoardCard);
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), phase: 'recruit', embers: 30, tier: 6, setId: 'set2', ...over } as RunState);
const play = (s: RunState, uid: string, extra: Partial<Action> = {}): RunState => reduce(s, { type: 'play', uid, ...extra } as Action);

describe('recastFx: one record per extra cast of the player\'s own play', () => {
  it('a plain cast records nothing', () => {
    const s = play(run({ board: [body('a', 'sandbag')], hand: [spell('s', 'sp_flutter')] }), 's', { targetUid: 'a' });
    expect(s.recastFx ?? []).toEqual([]);
    expect(s.recastFxSeq ?? 0).toBe(0);
  });

  it('a spell that casts twice on a minion records one extra cast on that minion', () => {
    const base = run({ board: [body('a', 'sandbag'), body('b', 'sandbag')], hand: [spell('s', 'sp_flutter')], nextSpellExtraCasts: 1 });
    expect(spellCasts(base, CARD_INDEX['sp_flutter']!)).toBe(2);
    const s = play(base, 's', { targetUid: 'a' });
    expect(s.recastFx).toEqual([{ spellId: 'sp_flutter', targetUid: 'a', phase: 'recruit' }]);
    expect(s.recastFxSeq).toBe(1);
  });

  it('three casts are two records, in order: the count is told at the signal', () => {
    const s = play(run({ board: [body('a', 'sandbag')], hand: [spell('s', 'sp_flutter')], nextSpellExtraCasts: 2 }), 's', { targetUid: 'a' });
    expect(s.recastFx).toEqual([
      { spellId: 'sp_flutter', targetUid: 'a', phase: 'recruit' },
      { spellId: 'sp_flutter', targetUid: 'a', phase: 'recruit' },
    ]);
    expect(s.recastFxSeq).toBe(2);
  });

  it('a spell with no target records its extra cast with no target', () => {
    const s = play(run({ board: [body('a', 'sandbag')], hand: [spell('g', 'growth')], nextSpellExtraCasts: 1 }), 'g');
    expect(s.recastFx).toEqual([{ spellId: 'growth', phase: 'recruit' }]);
  });

  it('does not change what the spell did', () => {
    const base = run({ board: [body('a', 'sandbag')], hand: [spell('s', 'sp_flutter')], nextSpellExtraCasts: 1 });
    const once = play({ ...base, nextSpellExtraCasts: undefined } as RunState, 's', { targetUid: 'a' });
    const twice = play(base, 's', { targetUid: 'a' });
    const gain = (s: RunState): number => s.board[0]!.health - 2;
    expect(gain(twice)).toBe(gain(once) * 2);
  });

  it('a repeat RUNE\'s share is the rune\'s cast, not a cast-again record', () => {
    const board = [body('a', 'stray'), body('b', 'stray'), body('c', 'stray')];
    const s = play(run({ board, hand: [spell('ale', 'wo_attack')], rngCursor: 7, runeSharedPour: true, ownedRunes: ['rune_shared_pour'] }), 'ale');
    expect((s.castFx ?? []).some((c) => c.source.kind === 'rune')).toBe(true);
    expect(s.recastFx ?? []).toEqual([]);
  });

  it('is per action: the next play clears it', () => {
    let s = play(run({ board: [body('a', 'sandbag')], hand: [spell('s', 'sp_flutter'), body('n', 'sandbag')], nextSpellExtraCasts: 1 }), 's', { targetUid: 'a' });
    expect(s.recastFx).toHaveLength(1);
    s = play(s, 'n', { toIndex: 1 });
    expect(s.recastFx).toEqual([]);
    expect(s.recastFxSeq, 'the counter only ever goes up').toBe(1);
  });
});

describe('recastFx: a body that casts the spell again on itself', () => {
  it('Mirrorwing: the first spell on it each turn records one extra cast on Mirrorwing', () => {
    const s = play(run({ tribes: ['dragon'], board: [body('m', 'd2_mirrorwing'), body('o', 'sandbag')], hand: [spell('s', 'sp_flutter')] }), 's', { targetUid: 'm' });
    expect(s.board.find((c) => c.uid === 'm')!.spellsOnThisTurn, 'the recast happened').toBe(2);
    expect(s.recastFx).toEqual([{ spellId: 'sp_flutter', targetUid: 'm', self: true, phase: 'recruit' }]);
  });

  it('Mirrorwing under a doubled cast: every extra resolution is one record', () => {
    const s = play(run({ tribes: ['dragon'], board: [body('m', 'd2_mirrorwing')], hand: [spell('s', 'sp_flutter')], nextSpellExtraCasts: 1 }), 's', { targetUid: 'm' });
    const total = s.board.find((c) => c.uid === 'm')!.spellsOnThisTurn!;
    expect(total).toBeGreaterThan(2);
    expect(s.recastFx).toHaveLength(total - 1);
    expect(s.recastFx!.every((r) => r.targetUid === 'm' && r.spellId === 'sp_flutter')).toBe(true);
  });

  it('a spell on another minion records nothing for Mirrorwing', () => {
    const s = play(run({ tribes: ['dragon'], board: [body('m', 'd2_mirrorwing'), body('o', 'sandbag')], hand: [spell('s', 'sp_flutter')] }), 's', { targetUid: 'o' });
    expect(s.recastFx ?? []).toEqual([]);
  });
});
