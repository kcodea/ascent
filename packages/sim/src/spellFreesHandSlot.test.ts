/**
 * A SPELL FREES ITS OWN HAND SLOT (player report 2026-12-15, R-SPELL-FREES-SLOT-01).
 *
 * "Played the spell to copy my guy and it didnt copy. The spell was my 10th card." A cast spell used to stay in the hand
 * until after its effect ran, so with a full hand the card it gives had no room and was lost. The spell now leaves the
 * hand first. Driven through the real reducer on both Shop spell paths (aimed and untargeted).
 */
import { describe, expect, it } from 'vitest';
import type { CardDef } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { CONFIG, createRun, handCap, reduce, type BoardCard, type RunState } from './index';

const probe = (id: string, over: Partial<CardDef> = {}): CardDef =>
  ({ id, name: id, tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true, ...over } as CardDef);
for (const c of [probe('sfh_beast', { tribe: 'beast' })]) CARD_INDEX[c.id] = c;

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[]): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set5'), tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], phase: 'recruit', tier: 6, embers: 60, discover: undefined, discoverQueue: undefined, board, hand } as RunState);
/** A full hand: filler spells (spells never combine into a triple), then the spell as the LAST card. */
const fullHandWith = (s: RunState, spellId: string): BoardCard[] =>
  [...Array.from({ length: handCap(s) - 1 }, (_, n) => card('sp_pocketchange', `f${n}`)), card(spellId, 'sp')];

describe('a spell cast from a full hand frees its own slot', () => {
  it('Mirror Image as the last card of a full hand still gives the copy', () => {
    const base = run([card('sfh_beast', 'b')], []);
    const before = { ...base, hand: fullHandWith(base, 'sp_mirrorimage') };
    expect(before.hand).toHaveLength(handCap(before));
    const after = reduce(before, { type: 'play', uid: 'sp', targetUid: 'b' });
    expect(after.hand.some((c) => c.uid === 'sp')).toBe(false);
    expect(after.hand).toHaveLength(handCap(after));
    expect(after.hand[after.hand.length - 1]).toMatchObject({ cardId: 'sfh_beast' });
  });
  it('Reinforcing Ale as the last card of a full hand still gives its minion', () => {
    const base = run([card('sfh_beast', 'b')], []);
    const before = { ...base, hand: fullHandWith(base, 'wo_reinforcement') };
    const after = reduce(before, { type: 'play', uid: 'sp' });
    expect(after.hand.some((c) => c.uid === 'sp')).toBe(false);
    expect(after.hand).toHaveLength(handCap(after));
    expect(after.hand.filter((c) => c.cardId !== 'sp_pocketchange')).toHaveLength(1);
  });
  it('the spell is not first in hand: the right card leaves and the order of the rest is kept', () => {
    const base = run([card('sfh_beast', 'b')], []);
    const hand = fullHandWith(base, 'sp_mirrorimage');
    const spell = hand.pop()!;
    hand.splice(3, 0, spell);
    const after = reduce({ ...base, hand }, { type: 'play', uid: 'sp', targetUid: 'b' });
    expect(after.hand.map((c) => c.uid).slice(0, -1)).toEqual(hand.filter((c) => c.uid !== 'sp').map((c) => c.uid));
    expect(after.hand[after.hand.length - 1]!.cardId).toBe('sfh_beast');
  });
  it('a refused cast still keeps the spell in hand', () => {
    const base = run([], []);
    const before = { ...base, hand: fullHandWith(base, 'sp_mirrorimage') };
    const after = reduce(before, { type: 'play', uid: 'sp' });
    expect(after.hand.map((c) => c.uid)).toEqual(before.hand.map((c) => c.uid));
  });
});
