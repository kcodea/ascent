/**
 * THE TRIPLE REWARD GOES INTO THE HAND FIRST (player report 2026-12-22, R-TRIPLE-REWARD-FIRST-01).
 *
 * A Gilded Defender beside Drakko gives 8 Tower Shields. They used to land before the Triple Reward, so a hand they filled
 * dropped it, and Corrupted Tome's second one with it. Driven through the real reducer on every Gilded play route.
 */
import { describe, expect, it } from 'vitest';
import type { CardDef } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { CONFIG, createRun, handCap, reduce, type BoardCard, type RunState } from './index';

const probe = (id: string, over: Partial<CardDef> = {}): CardDef =>
  ({ id, name: id, tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true, ...over } as CardDef);
CARD_INDEX['trf_mech'] = probe('trf_mech', { tribe: 'mech' });

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set5'), phase: 'recruit', tier: 6, embers: 60, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const filler = (n: number): BoardCard[] => Array.from({ length: n }, (_, i) => card('sp_pocketchange', `f${i}`));
const count = (s: RunState, id: string): number => s.hand.filter((c) => c.cardId === id).length;

describe('R-TRIPLE-REWARD-FIRST-01: a Gilded minion pays its Triple Reward before its Shout fills the hand', () => {
  it('Defender beside Drakko with Corrupted Tome: both rewards land, the Shields take what is left', () => {
    const s = run([card('drummer', 'd')], [...filler(4), card('n3_defender', 'g', { golden: true })], { runeCorruptedTome: true });
    const after = reduce(s, { type: 'play', uid: 'g' });
    expect(count(after, 'discoverspell')).toBe(2);
    expect(after.hand).toHaveLength(handCap(after));
    expect(count(after, 'tower_shield')).toBe(handCap(after) - 4 - 2);
    expect(after.hand.slice(4, 6).every((c) => c.cardId === 'discoverspell')).toBe(true);
  });
  it('played as the last card of a full hand, the reward takes its slot', () => {
    const base = run([], []);
    const after = reduce({ ...base, hand: [...filler(handCap(base) - 1), card('n3_defender', 'g', { golden: true })] }, { type: 'play', uid: 'g' });
    expect(count(after, 'discoverspell')).toBe(1);
    expect(count(after, 'tower_shield')).toBe(0);
  });
  it('with room for everything, each arrives exactly once', () => {
    const after = reduce(run([], [card('n3_defender', 'g', { golden: true })]), { type: 'play', uid: 'g' });
    expect([count(after, 'discoverspell'), count(after, 'tower_shield')]).toEqual([1, 4]);
    const plain = reduce(run([], [card('n3_defender', 'p')]), { type: 'play', uid: 'p' });
    expect([count(plain, 'discoverspell'), count(plain, 'tower_shield')]).toEqual([0, 2]);
  });
  it('a Gilded Magnetic welded onto a minion still pays once', () => {
    const after = reduce(run([card('trf_mech', 'm')], [card('cling', 'g', { golden: true })]), { type: 'play', uid: 'g', toIndex: 0 });
    expect(after.board).toHaveLength(1);
    expect(count(after, 'discoverspell')).toBe(1);
  });
  it('an aimed Shout pays once, on the pick, and never for an aim that is only open', () => {
    const s = run([card('impoverseer', 'm')], [card('dm_agent', 'g', { golden: true })]);
    const open = reduce(s, { type: 'play', uid: 'g' });
    expect(open.pendingTarget?.uid).toBe('g');
    expect(count(open, 'discoverspell')).toBe(0);
    const after = reduce(open, { type: 'battlecryTarget', targetUid: 'm' });
    expect(after.board.some((c) => c.uid === 'g')).toBe(true);
    expect(count(after, 'discoverspell')).toBe(1);
  });
});
