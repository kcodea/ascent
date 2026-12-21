/**
 * CHRONOS, DRAWING IN TIME (R-CHRONOS-DRAW-01): the engine names the End of Turn repeats a Chronos adds, so the UI can show him
 * drawing each one in. Only HIS repeats carry the mark: the first, normal fire never does, nor a repeat Chrono Staff, Parliament
 * of Flame or Uron adds. Two Chronos never add up, so the best one (Gilded first, then the left-most) is named. Presentation only:
 * what fires is unchanged.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { chronosOfFire, type SourceTriggerEvent } from '@game/core';
import { createRun, endOfTurnRepeats, reduceWithPresentation, type BoardCard, type RunState } from './index';

const card = (uid: string, cardId: string, golden = false): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack: 3, health: 3, keywords: [], golden }) as BoardCard;
const shop = (board: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(3, 'warden'), phase: 'recruit', board, hand: [], ...over }) as RunState;
const get = (id: string) => CARD_INDEX[id];

/** The End of Turn beats a minion's own effect opened, in order, with the Chronos each names. */
function eotMarks(s: RunState, uid: string): Array<string | null> {
  const { batch } = reduceWithPresentation(s, { type: 'faceOmen' }, true);
  return batch!.events
    .filter((e): e is SourceTriggerEvent => (e as { type: string }).type === 'sourceTrigger')
    .filter((e) => e.phase === 'endOfTurn' && e.source.uid === uid && e.trigger === 'endOfTurn')
    .map((e) => e.chronos?.uid ?? null);
}

describe('chronosOfFire', () => {
  it('names him on the repeats he adds, never the first fire', () => {
    const b = [card('c', 'chronos')];
    expect([0, 1].map((r) => chronosOfFire(b, get, r))).toEqual([null, 'c']);
  });
  it('a Gilded Chronos adds two', () => {
    const b = [card('c', 'chronos', true)];
    expect([0, 1, 2].map((r) => chronosOfFire(b, get, r))).toEqual([null, 'c', 'c']);
  });
  it('two Chronos: the Gilded one, else the left-most, and still only one extra each fire', () => {
    expect([0, 1, 2].map((r) => chronosOfFire([card('a', 'chronos'), card('b', 'chronos')], get, r))).toEqual([null, 'a', null]);
    expect([0, 1, 2].map((r) => chronosOfFire([card('a', 'chronos'), card('g', 'chronos', true)], get, r))).toEqual([null, 'g', 'g']);
  });
  it('with Uron, the fire Uron gives is not his, its own repeat is', () => {
    const b = [card('c', 'chronos'), card('u', 'uron')];
    expect([0, 1, 2, 3].map((r) => chronosOfFire(b, get, r))).toEqual([null, 'c', null, 'c']);
  });
  it('no Chronos, no mark; past the multiplied fires (Chrono Staff, Parliament) no mark', () => {
    expect(chronosOfFire([card('u', 'uron')], get, 1)).toBeNull();
    expect(chronosOfFire([card('c', 'chronos')], get, 2)).toBeNull();
  });
});

describe('the End of Turn beats carry his mark', () => {
  it('Chronos: the repeat of each End of Turn minion names him, the first fire does not', () => {
    const s = shop([card('a', 'k_assembler'), card('c', 'chronos'), card('k', 'k_assembler')]);
    expect(endOfTurnRepeats(s)).toBe(2);
    expect(eotMarks(s, 'a')).toEqual([null, 'c']);
    expect(eotMarks(shop([card('a', 'k_assembler'), card('c', 'chronos'), card('k', 'k_assembler')]), 'k')).toEqual([null, 'c']);
  });
  it('Gilded Chronos: both repeats are his', () => {
    expect(eotMarks(shop([card('a', 'k_assembler'), card('c', 'chronos', true)]), 'a')).toEqual([null, 'c', 'c']);
  });
  it("Chrono Staff's extra fire is not his", () => {
    expect(eotMarks(shop([card('a', 'k_assembler'), card('c', 'chronos')], { extraEotThisTurn: true }), 'a')).toEqual([null, 'c', null]);
  });
  it('a repeat-per-tick effect names him on every tick of his repeat, each with its tick', () => {
    const s = shop([card('f', 'dw_foreman'), card('d1', 'dw_brunni'), card('c', 'chronos'), card('d2', 'dw_brunni')], { playedThisTurn: ['dw_brunni', 'dw_brunni'] } as Partial<RunState>);
    const { batch } = reduceWithPresentation(s, { type: 'faceOmen' }, true);
    const ticks = batch!.events
      .filter((e): e is SourceTriggerEvent => (e as { type: string }).type === 'sourceTrigger')
      .filter((e) => e.phase === 'endOfTurn' && e.source.uid === 'f' && e.trigger === 'endOfTurn');
    const n = ticks.length / 2;
    expect(n).toBeGreaterThan(1);
    expect(ticks.slice(0, n).every((e) => !e.chronos)).toBe(true);
    expect(ticks.slice(n).map((e) => e.chronos)).toEqual(Array.from({ length: n }, (_, t) => ({ uid: 'c', tick: t })));
  });
  it('the mark changes nothing that happens', () => {
    const a = shop([card('a', 'k_assembler'), card('c', 'chronos', true), card('k', 'k_assembler')]);
    const plain = reduceWithPresentation(structuredClone(a), { type: 'faceOmen' }, false).state;
    const shown = reduceWithPresentation(structuredClone(a), { type: 'faceOmen' }, true).state;
    expect(shown.board.map((c) => [c.uid, c.attack, c.health])).toEqual(plain.board.map((c) => [c.uid, c.attack, c.health]));
  });
});
