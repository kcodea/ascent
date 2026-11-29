/**
 * THE AUTO-PLAYER ANSWERS EVERY PENDING AIM (Outskirts 32 integration, 2026-11-29).
 *
 * `autoplayRun` records the boards a generated lobby seat fields. It used to answer a pending aim with the left-most
 * board body only, so an aim with its own legality rule (Baby Gastrid: a friendly DWARF) was refused and the recording
 * ended on the spot: `autoplayRun(11, 'soren')` stopped at wave 6. It now offers every body until one is accepted, and
 * backs out cleanly when none is.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { CONFIG, createRun, reduce, type BoardCard, type RunState } from './index';
import { autoplayRun } from './snapshot';
import { pendingAimAnswer } from './aimAnswer';

const card = (id: string, uid: string): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false } as BoardCard;
};

describe('autoplayRun and aimed Shouts', () => {
  it('the case that stalled: a Baby Gastrid aim whose left-most body is not a Dwarf has a legal answer further right', () => {
    const nonDwarf = Object.values(CARD_INDEX).find((c) => !c.spell && !c.token && c.tribe === 'beast' && !c.tribe2 && c.effects.length === 0)!;
    const base = { ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set2'), phase: 'recruit', tier: 6, embers: 20, discover: undefined, discoverQueue: undefined,
      board: [card(nonDwarf.id, 'left'), card('dw_brunni', 'dwarf')], hand: [card('dw_dorrin', 'aim')] } as RunState;
    const opened = reduce(base, { type: 'play', uid: 'aim' });
    expect(opened.pendingTarget?.uid).toBe('aim');
    expect(reduce(opened, { type: 'battlecryTarget', targetUid: 'left' }), 'the left-most body is refused').toBe(opened);
    // The shared answer every scripted driver gives: the first body the reducer accepts.
    expect(pendingAimAnswer(base), 'no aim open').toBeNull();
    expect(pendingAimAnswer(opened)).toEqual({ type: 'battlecryTarget', targetUid: 'dwarf' });
    const done = reduce(opened, pendingAimAnswer(opened)!);
    expect(done.pendingTarget).toBeUndefined();
    expect(done.board.some((c) => c.uid === 'aim')).toBe(true);
  });

  it('where the left-most body is legal it is still the answer, and an aim nothing can answer is backed out of', () => {
    const base = { ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set2'), phase: 'recruit', tier: 6, embers: 20, discover: undefined, discoverQueue: undefined,
      board: [card('dw_brunni', 'd1'), card('dw_orin', 'd2')], hand: [card('dw_dorrin', 'aim')] } as RunState;
    const opened = reduce(base, { type: 'play', uid: 'aim' });
    expect(pendingAimAnswer(opened)).toEqual({ type: 'battlecryTarget', targetUid: 'd1' });
    // The Dwarves leave under the open aim: no body is legal now, so the answer is the click-away, and it clears the aim.
    const stranded = { ...opened, board: [] } as RunState;
    expect(pendingAimAnswer(stranded)).toEqual({ type: 'cancelChoice' });
    const backedOut = reduce(stranded, pendingAimAnswer(stranded)!);
    expect(backedOut.pendingTarget).toBeUndefined();
    expect(backedOut.hand.some((c) => c.uid === 'aim'), 'the card is still in hand').toBe(true);
  });

  it("autoplayRun(11, 'soren') plays past wave 6", () => {
    const snaps = autoplayRun(11, 'soren');
    expect(snaps.length).toBeGreaterThan(6);
    expect(snaps.map((b) => b.wave)).toEqual(snaps.map((_, i) => i + 1)); // one board per wave, none skipped
  });

  it('no recording ends early across heroes and seeds, and each is a pure function of its inputs', () => {
    for (const hero of ['soren', 'warden', 'indy', 'myra', 'albus']) {
      for (const seed of [3, 7, 11, 21]) {
        const snaps = autoplayRun(seed, hero);
        expect(snaps.length, `${hero}/${seed}`).toBeGreaterThan(6);
      }
    }
    expect(autoplayRun(11, 'soren')).toEqual(autoplayRun(11, 'soren'));
  });
});
